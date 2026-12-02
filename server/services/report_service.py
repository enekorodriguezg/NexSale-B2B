import threading
import logging
import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from fpdf import FPDF

from server.models import Order, User
from server.core.app_settings import app_settings
from server.core import rsa_crypto
from server.constants import UserRole

### --------------------------------------------------###

logger = logging.getLogger("nexsale.reports")

MAX_CONCURRENT_REPORTS = 3
report_semaphore = threading.Semaphore(MAX_CONCURRENT_REPORTS)

active_reports = 0
active_reports_lock = threading.Lock()

### --------------------------------------------------###

def _pdf_text(text: str) -> str:
    """The built-in PDF fonts only support Latin-1: turn letters like č, ć, š, ž, đ into c, c, s, z, d."""
    text = text.replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFKD", text)
    return text.encode("latin-1", errors = "ignore").decode("latin-1")

def _rtf_text(text: str) -> str:
    """Escapes RTF control characters and writes non-ASCII letters as RTF Unicode codes (\\uN?)."""
    result = []
    for char in text:
        if char in "\\{}":
            result.append("\\" + char)
        elif ord(char) > 127:
            result.append(f"\\u{ord(char)}?")
        else:
            result.append(char)
    return "".join(result)

def _create_pdf_report(order: Order) -> bytearray:
    currency = app_settings.currency
    pdf = FPDF()
    pdf.add_page()

    #Master: company and order data
    pdf.set_font("helvetica", "B", 12)
    pdf.cell(0, 8, _pdf_text(app_settings.company_name), new_x = "LMARGIN", new_y = "NEXT")
    pdf.set_font("helvetica", "B", 16)
    pdf.cell(0, 12, f"Invoice - Order #{order.id}", new_x = "LMARGIN", new_y = "NEXT", align = "C")

    pdf.set_font("helvetica", "", 11)
    pdf.cell(0, 7, f"Date: {order.created_at:%d/%m/%Y %H:%M}", new_x = "LMARGIN", new_y = "NEXT")
    pdf.cell(0, 7, _pdf_text(f"Customer: {order.customer_name}"), new_x = "LMARGIN", new_y = "NEXT")
    pdf.cell(0, 7, f"Tax ID (OIB): {order.customer_tax_id}", new_x = "LMARGIN", new_y = "NEXT")
    pdf.cell(0, 7, f"Status: {order.status}", new_x = "LMARGIN", new_y = "NEXT")
    pdf.ln(6)

    #Detail: one row per order item, with the data of its product
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(30, 9, "SKU", border = 1)
    pdf.cell(70, 9, "Product", border = 1)
    pdf.cell(20, 9, "Qty", border = 1, align = "R")
    pdf.cell(35, 9, "Unit price", border = 1, align = "R")
    pdf.cell(0, 9, "Subtotal", border = 1, align = "R", new_x = "LMARGIN", new_y = "NEXT")

    pdf.set_font("helvetica", "", 11)
    for item in order.items:
        pdf.cell(30, 9, _pdf_text(item.product.sku), border = 1)
        pdf.cell(70, 9, _pdf_text(item.product.name), border = 1)
        pdf.cell(20, 9, str(item.quantity), border = 1, align = "R")
        pdf.cell(35, 9, f"{item.unit_price:.2f}", border = 1, align = "R")
        pdf.cell(0, 9, f"{item.calculate_subtotal():.2f}", border = 1, align = "R", new_x = "LMARGIN", new_y = "NEXT")

    pdf.ln(4)
    pdf.set_font("helvetica", "B", 12)
    pdf.cell(155, 8, f"Units: {order.get_num_of_items()}    Total:", align = "R")
    pdf.cell(0, 8, f"{order.base_total:.2f} {currency}", align = "R", new_x = "LMARGIN", new_y = "NEXT")

    return pdf.output()

def _create_rtf_report(order: Order) -> bytes:
    currency = app_settings.currency
    rtf_lines = [
        r"{\rtf1\ansi\ansicpg1252\deff0{\fonttbl{\f0\fswiss Helvetica;}}",
        r"\f0\fs22\pard",
        rf"{{\b {_rtf_text(app_settings.company_name)}\par}}",
        rf"{{\b\fs32 Invoice - Order #{order.id}\par}}",
        rf"Date: {order.created_at:%d/%m/%Y %H:%M}\par",
        rf"Customer: {_rtf_text(order.customer_name)}\par",
        rf"Tax ID (OIB): {order.customer_tax_id}\par",
        rf"Status: {order.status}\par",
        r"\par",
        r"{\b SKU \tab Product \tab Qty \tab Unit price \tab Subtotal\par}",
    ]

    for item in order.items:
        rtf_lines.append(
            rf"{_rtf_text(item.product.sku)} \tab {_rtf_text(item.product.name)} \tab {item.quantity} "
            rf"\tab {item.unit_price:.2f} \tab {item.calculate_subtotal():.2f}\par"
        )

    rtf_lines.append(r"\par")
    rtf_lines.append(rf"{{\b Units: {order.get_num_of_items()}    Total: {order.base_total:.2f} {_rtf_text(currency)}\par}}")
    rtf_lines.append(r"}")

    return "\n".join(rtf_lines).encode("ascii")

### --------------------------------------------------###

def create_report(order_id: int, format: str, db: Session, current_user: User):
    global active_reports
    media_type: str = f"application/{format}"
    file_extension: str = format

    with report_semaphore:
        with active_reports_lock:
            active_reports += 1
            current = active_reports
        logger.info(f"Generating report for order {order_id} (active: {current}/{MAX_CONCURRENT_REPORTS})")
        try:
            stmt = select(Order).where(Order.id == order_id)
            order: Order = db.execute(stmt).scalar_one_or_none()

            if not order:
                raise HTTPException(
                    status_code = status.HTTP_404_NOT_FOUND,
                    detail = f"Order with ID {order_id} not found"
                )

            if current_user.role == UserRole.COMMERCIAL and order.user_id != current_user.id:
                raise HTTPException(
                    status_code = status.HTTP_403_FORBIDDEN,
                    detail = "You can only download the invoices of your own orders"
                )

            if format == "pdf":
                file_bytes = _create_pdf_report(order = order)
            elif format == "rtf":
                file_bytes = _create_rtf_report(order = order)
            else:
                raise HTTPException(
                    status_code = status.HTTP_400_BAD_REQUEST,
                    detail = "Invalid report format"
                )

            file_bytes = bytes(file_bytes)
            signature = rsa_crypto.sign_data(file_bytes)

            return file_bytes, media_type, file_extension, signature

        except HTTPException:
            raise

        except Exception as e:
            raise HTTPException(
                status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail = "An unexpected error occured during report generation"
            ) from e

        finally:
            with active_reports_lock:
                active_reports -= 1
