import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:printing/printing.dart';

/// The guest's "Tax Invoice", the same document as the website's
/// `downloadCustomerBookingInvoice`: built as HTML, then saved/shared as a PDF.
class BookingInvoice {
  static String _money(num v) => NumberFormat('#,##,##0.00', 'en_IN').format(v);

  static double _n(dynamic v) => v is num ? v.toDouble() : double.tryParse('${v ?? ''}') ?? 0;

  static String? _text(List<dynamic> values) {
    for (final v in values) {
      if (v == null) continue;
      final t = '$v'.trim();
      if (t.isNotEmpty && !['NA', 'N/A', '-'].contains(t.toUpperCase())) return t;
    }
    return null;
  }

  static String _esc(dynamic v) => '${v ?? 'NA'}'
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');

  static DateTime? _date(dynamic v) => v == null ? null : DateTime.tryParse('$v')?.toLocal();

  static String _fmtDate(dynamic v) {
    final d = _date(v);
    return d == null ? (v == null ? 'NA' : '$v') : DateFormat('dd-MMM-yyyy').format(d);
  }

  static String _fmtDateTime(dynamic v) {
    final d = _date(v);
    return d == null ? 'NA' : DateFormat('dd MMM yyyy hh:mm').format(d);
  }

  static String _time(String raw) {
    final m = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(raw.trim());
    if (m == null) return raw;
    final h = int.parse(m.group(1)!);
    return '${h % 12 == 0 ? 12 : h % 12}:${m.group(2)} ${h >= 12 ? 'PM' : 'AM'}';
  }

  static String _timeOf(dynamic v, String fallback) {
    final t = '${v ?? fallback}';
    return t.contains('AM') || t.contains('PM') ? t : _time(t);
  }

  static String invoiceNo(Map<String, dynamic> b) {
    final explicit = _text([
      b['customer_invoice_no'],
      b['tax_invoice_no'],
      b['booking_invoice_no'],
      b['invoice_no'],
      b['invoice_number'],
    ]);
    if (explicit == null) return 'NA';
    if (explicit.toUpperCase().startsWith('STRB/')) {
      return 'STRC/${explicit.split('/').skip(1).join('/')}';
    }
    return explicit;
  }

  static const _ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
    'Eighteen', 'Nineteen'
  ];
  static const _tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  static String _words(int n) {
    if (n == 0) return 'Zero';
    String under100(int x) =>
        x < 20 ? _ones[x] : '${_tens[x ~/ 10]}${x % 10 != 0 ? ' ${_ones[x % 10]}' : ''}';
    String under1000(int x) =>
        '${x >= 100 ? '${_ones[x ~/ 100]} Hundred${x % 100 != 0 ? ' ' : ''}' : ''}${x % 100 != 0 ? under100(x % 100) : ''}';
    final crore = n ~/ 10000000;
    final lakh = (n % 10000000) ~/ 100000;
    final thousand = (n % 100000) ~/ 1000;
    final rest = n % 1000;
    return [
      if (crore > 0) '${under1000(crore)} Crore',
      if (lakh > 0) '${under1000(lakh)} Lakh',
      if (thousand > 0) '${under1000(thousand)} Thousand',
      if (rest > 0) under1000(rest),
    ].join(' ');
  }

  static String _amountWords(double amount) {
    final paise = (amount * 100).round();
    final rupees = paise ~/ 100;
    final frac = paise % 100;
    return '${_words(rupees)}${frac > 0 ? ' and ${_words(frac)} Paise' : ''}';
  }

  static const _terms = [
    'This booking is made through X-Space360 and is identified by the unique X-Space360 Booking ID.',
    'Guests must carry valid government-issued photo identification as required for check-in and applicable property rules.',
    'Cancellation, refund and modification will be governed by the X-Space360-approved policy applicable to the booking and captured at the time of booking.',
    'The X-Space360 Booking ID must be quoted for booking-related communication.',
    'Force Majeure will be dealt with under the applicable X-Space360 Force Majeure/Exception Policy and applicable law.',
    'Eligible refunds will be processed according to the X-Space360 Refund Policy.',
    'X-Space360 will initiate eligible refunds within the approved processing period. Actual credit time may depend on the payment gateway/bank.',
    'The X-Space360 Booking ID/Booking Confirmation is the official booking reference.',
    'Guest should retain a digital or printed copy of the booking confirmation.',
    'Valid government-issued photo ID may be required at check-in, subject to applicable law and property requirements.',
    'Safety, fraud, serious service failures and statutory matters may be reported outside this period where appropriate.',
    'The exact legal wording will be finalized by Legal.',
  ];

  /// [booking] is the booking's JSON as the server sent it.
  static String html(Map<String, dynamic> booking) {
    final b = booking;
    final prop = <String, dynamic>{
      if (b['property'] is Map) ...Map<String, dynamic>.from(b['property'] as Map),
    };
    final guest = b['guest'] is Map ? Map<String, dynamic>.from(b['guest'] as Map) : <String, dynamic>{};
    final host = <String, dynamic>{
      if (prop['owner'] is Map) ...Map<String, dynamic>.from(prop['owner'] as Map),
      if (prop['host'] is Map) ...Map<String, dynamic>.from(prop['host'] as Map),
      if (b['host'] is Map) ...Map<String, dynamic>.from(b['host'] as Map),
    };

    final total = _n(b['total_amount']);
    final paid = _n(b['paid_amount'] ?? b['amount_paid']) > 0 ? _n(b['paid_amount'] ?? b['amount_paid']) : total;
    final discount = _n(b['discount_amount'] ?? b['customer_discount_amount']);
    final tax = b['gst_amount'] ?? b['tax_amount'] ?? b['taxes'];
    final taxes = tax != null
        ? _n(tax)
        : _n(b['cgst']) + _n(b['sgst']) + _n(b['igst']);
    final extra = _n(b['extra_charges_total'] ?? b['total_extra_charges'] ?? b['platform_fee'] ?? b['service_fee'] ?? b['convenience_fee']);
    final base = (b['customer_base_amount'] ?? b['base_amount']) != null
        ? _n(b['customer_base_amount'] ?? b['base_amount'])
        : paid - taxes - extra + discount;
    final taxable = b['taxable_amount'] != null ? _n(b['taxable_amount']) : paid - taxes;
    final taxableValue = taxable > 0 ? taxable : (base + extra - discount);
    final cgst = b['cgst'] != null ? _n(b['cgst']) : (_n(b['igst']) > 0 ? 0.0 : taxes / 2);
    final sgst = b['sgst'] != null ? _n(b['sgst']) : (_n(b['igst']) > 0 ? 0.0 : taxes / 2);

    final propertyName = _text([prop['title'], prop['property_name'], prop['name'], b['property_name'], prop['property_id'], b['property_id']]) ?? 'NA';
    final address = [prop['address'] ?? b['property_address'], prop['city'], prop['state'], prop['pin_code']]
            .where((e) => '${e ?? ''}'.trim().isNotEmpty)
            .join(', ');
    final customerName = _text([guest['full_name'], guest['name'], b['customer_name'], b['guest_name']]) ?? 'Guest';
    final customerPhone = _text([guest['phone'], b['guest_phone'], b['customer_phone'], b['phone']]) ?? 'NA';
    final customerEmail = _text([guest['email'], b['guest_email'], b['customer_email'], b['email']]) ?? 'NA';
    final customerGst = _text([guest['gst_number'], b['guest_gst_number'], b['customer_gst_number'], b['gst_number']]);
    final roomType = _text([prop['room_type'], prop['bhk_type'], prop['property_type'], b['room_type'], b['property_type']]) ?? 'Standard';
    final unit = _text([b['unit_name'], b['unit_id']]);
    final ownerName = _text([host['full_name'], host['name'], prop['owner_name'], b['host_name'], b['owner_name']]) ?? 'Property Owner';
    final ownerPhone = _text([host['phone'], host['mobile'], prop['owner_phone'], prop['contact_phone'], b['host_phone'], b['owner_phone']]) ?? 'NA';

    final checkIn = b['check_in_date'] ?? b['check_in'] ?? b['start_date'];
    final checkOut = b['check_out_date'] ?? b['check_out'] ?? b['end_date'];
    final inTime = _timeOf(prop['check_in_time'] ?? b['check_in_time'], '12:00 PM');
    final outTime = _timeOf(prop['check_out_time'] ?? b['check_out_time'], '11:00 AM');
    final inDate = _date(checkIn), outDate = _date(checkOut);
    final nights = b['nights'] ??
        (inDate != null && outDate != null
            ? (outDate.difference(inDate).inDays).clamp(1, 9999)
            : 1);
    final guests = b['number_of_guests'] ?? b['guests'] ?? b['guest_count'] ?? 'NA';
    final payRef = _text([b['razorpay_payment_id'], b['upi_transaction_id'], b['payment_id'], b['transaction_id']]) ?? 'NA';
    final payMode = _text([b['payment_method']]) ?? (b['upi_transaction_id'] != null ? 'UPI' : 'Online Payment');

    final amenities = <String>{
      for (final a in [...(prop['amenities'] as List? ?? const []), ...(prop['top_amenities'] as List? ?? const [])])
        if ('${a is Map ? (a['label'] ?? a['name'] ?? '') : a}'.trim().isNotEmpty)
          '${a is Map ? (a['label'] ?? a['name']) : a}'
              .replaceAll('_', ' ')
              .split(' ')
              .map((w) => w.isEmpty ? w : '${w[0].toUpperCase()}${w.substring(1).toLowerCase()}')
              .join(' '),
    }.take(8).toList();
    final shownAmenities = amenities.isEmpty ? ['Property Amenities as per listing'] : amenities;

    final no = invoiceNo(b);
    final created = b['created_at'];
    final unitWord = '${prop['category'] ?? ''}'.toLowerCase() == 'event' ? 'Day' : 'Night';

    return '''<!doctype html><html><head><meta charset="utf-8" />
<style>
@page { size: A4 portrait; margin: 8mm; }
* { box-sizing: border-box; }
body { margin:0; font-family: Arial, Helvetica, sans-serif; font-size:10px; line-height:1.25; color:#000; }
.invoice { border:1px solid #000; }
.title { text-align:center; font-size:12px; font-weight:900; text-transform:uppercase; padding:5px; border-bottom:1px solid #000; }
table { width:100%; border-collapse:collapse; table-layout:fixed; }
td, th { padding:5px 6px; vertical-align:top; overflow-wrap:anywhere; font-size:8.5px; }
.hdr td { border-bottom:1px solid #000; }
.hdr td.l { width:50%; border-right:1px solid #000; }
.sec { font-weight:900; font-size:9.5px; padding:5px 6px; border-bottom:1px solid #000; text-transform:uppercase; }
.party td { width:50%; border-bottom:1px solid #000; }
.party td.l { border-right:1px solid #000; }
.det td { border-bottom:1px solid #000; }
.det td.k { width:50%; font-weight:900; border-right:1px solid #000; }
.am { border-bottom:1px solid #000; padding:8px 10px; font-size:8.5px; }
.am span { display:inline-block; width:48%; border:1px solid #e5e7eb; border-radius:6px; padding:5px 7px; margin:0 1% 5px 0; font-weight:800; }
.price td, .price th { border-bottom:1px solid #000; text-align:left; }
.price .d { width:50%; border-right:1px solid #000; }
.tot td { font-weight:900; }
.sum td { border-bottom:1px solid #000; font-size:8.8px; padding:8px 9px; }
.th { font-weight:900; font-size:9px; text-transform:uppercase; padding:8px 9px; }
.terms { font-size:8px; line-height:1.45; padding:0 9px 6px; }
.terms ol { margin:0; padding-left:14px; } .terms li { margin-bottom:4px; }
</style></head><body><section class="invoice">
<div class="title">Tax Invoice</div>
<table class="hdr"><tr>
<td class="l"><div style="font-size:11px;font-weight:800;margin-bottom:2px">Golden Rich Financial &amp; Real Estate Solutions Pvt. Ltd.</div>
Office No-804, Royal Avaan Avenue, Opp. Bhosla School Gate,<br/>Jehan Circle, Gangapur Road Nashik-422013<br/>
<b>GSTIN/UIN:</b> 27AAKCG1285C1ZP<br/><b>State Name :</b> Maharashtra, Code : 27<br/>
<b>Contact :</b> 9225586001<br/><b>Mail:</b> finance.director@goldenrichproperties.com</td>
<td>Invoice No. : ${_esc(no)}<br/>Invoice Date: ${_esc(_fmtDate(created))}
<div style="border-top:1px solid #000;margin:4px -6px 0;padding:4px 6px 0"><b>Booking Confirmed</b><br/>
Booking ID: ${_esc(b['booking_id'] ?? b['id'])}<br/>Payment Ref.: ${_esc(payRef)}<br/>Booked on &ndash; ${_esc(_fmtDateTime(created))}</div></td>
</tr></table>
<div class="sec">BOOKING DETAILS</div>
<table class="party"><tr>
<td class="l"><b>Property Owner Details:</b><br/>${_esc(ownerName)}<br/>Property: ${_esc(propertyName)}<br/>${_esc(address.isEmpty ? 'NA' : address)}<br/>Contact No. ${_esc(ownerPhone)}</td>
<td><b>Guest Name:</b><br/>${_esc(customerName)}<br/>Contact No. ${_esc(customerPhone)}<br/>Email: ${_esc(customerEmail)}<br/>
GSTIN: ${customerGst != null ? _esc(customerGst) : '27XXXXXXXXXXXXX [Optional]'}<br/>Property / Hotel- ${_esc(propertyName)}<br/>
Booking Status - Booking Confirmed<br/>Room Type - ${_esc(roomType)}${unit != null ? '<br/>Booked Unit - ${_esc(unit)}' : ''}</td>
</tr></table>
<table class="det">
<tr><td class="k">Check-in</td><td>${_esc(checkIn == null ? 'NA' : '${_fmtDate(checkIn)} $inTime')}</td></tr>
<tr><td class="k">Check-out</td><td>${_esc(checkOut == null ? 'NA' : '${_fmtDate(checkOut)} $outTime')}</td></tr>
<tr><td class="k">Stay</td><td>${_esc(nights)} $unitWord(s)</td></tr>
<tr><td class="k">No of Guest</td><td>${_esc(guests)}</td></tr>
<tr><td class="k">Payment Mode / Status</td><td>${_esc(payMode)} / ${_esc(b['payment_status'] ?? 'Paid')}</td></tr>
</table>
<div class="sec">PROPERTY AMENITIES</div>
<div class="am">${shownAmenities.map((a) => '<span>&bull; ${_esc(a)}</span>').join()}</div>
<div class="sec" style="text-transform:none">Price summary</div>
<table class="price"><tr><th class="d">Description</th><th>Amount (Rs.)</th></tr>
<tr><td class="d">Accommodation / Property Booking &ndash; ${_esc(propertyName)}<br/>Stay: ${_esc(nights)} $unitWord | Room: ${_esc(roomType)}</td><td>${_money(taxableValue)}</td></tr>
<tr><td class="d">Taxable Value</td><td>${_money(taxableValue > 0 ? taxableValue : base)}</td></tr>
<tr><td class="d">CGST</td><td>${_money(cgst)}</td></tr>
<tr><td class="d">SGST</td><td>${_money(sgst)}</td></tr>
<tr class="tot"><td class="d">Total Price</td><td>${_money(paid)}</td></tr></table>
<table class="sum"><tr><td><b>Amount Paid by ${_esc(payMode)}:</b> Rs. ${_money(paid)}</td></tr>
<tr><td><b>Amount in Words:</b> Indian Rupees ${_esc(_amountWords(paid))} Only</td></tr></table>
<div class="th">TERMS &amp; CONDITIONS</div>
<div class="terms"><ol>${_terms.map((t) => '<li>${_esc(t)}</li>').join()}</ol></div>
</section></body></html>''';
  }

  /// Opens the system share / save sheet with the invoice as a PDF.
  static Future<void> share(Map<String, dynamic> booking) async {
    final id = '${booking['booking_id'] ?? 'booking'}';
    final no = invoiceNo(booking);
    final name = (no == 'NA' ? id : no).replaceAll(RegExp(r'[^A-Za-z0-9_-]+'), '_');
    // ignore: deprecated_member_use
    final bytes = await Printing.convertHtml(
      format: const PdfPageFormat(595.28, 841.89, marginAll: 22.7),
      html: html(booking),
    );
    await Printing.sharePdf(bytes: bytes, filename: '$name.pdf');
  }
}
