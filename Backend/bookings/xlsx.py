"""Minimal standards-compliant XLSX writer for read-only report exports."""

from io import BytesIO
from xml.etree.ElementTree import Element, SubElement, tostring
from zipfile import ZIP_DEFLATED, ZipFile


NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"


def _column(number):
    result = ""
    while number:
        number, remainder = divmod(number - 1, 26)
        result = chr(65 + remainder) + result
    return result


def create_xlsx(rows):
    worksheet = Element("worksheet", {"xmlns": NS})
    views = SubElement(worksheet, "sheetViews")
    SubElement(views, "sheetView", {"workbookViewId": "0", "rightToLeft": "1"})
    sheet_data = SubElement(worksheet, "sheetData")
    for row_number, values in enumerate(rows, 1):
        row = SubElement(sheet_data, "row", {"r": str(row_number)})
        for column_number, value in enumerate(values, 1):
            cell = SubElement(row, "c", {"r": f"{_column(column_number)}{row_number}"})
            if isinstance(value, (int, float)) and not isinstance(value, bool):
                SubElement(cell, "v").text = str(value)
            else:
                cell.set("t", "inlineStr")
                SubElement(SubElement(cell, "is"), "t").text = str(value or "")
    output = BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        archive.writestr("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        archive.writestr("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="گزارش رزروها" sheetId="1" r:id="rId1"/></sheets></workbook>')
        archive.writestr("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        archive.writestr("xl/worksheets/sheet1.xml", b'<?xml version="1.0" encoding="UTF-8"?>' + tostring(worksheet, encoding="utf-8"))
    return output.getvalue()
