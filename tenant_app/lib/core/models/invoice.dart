class LineItem {
  final String id;
  final String type;
  final String description;
  final double amount;

  const LineItem({
    required this.id,
    required this.type,
    required this.description,
    required this.amount,
  });

  factory LineItem.fromJson(Map<String, dynamic> j) => LineItem(
        id: j['id'] as String,
        type: j['type'] as String,
        description: j['description'] as String,
        amount: double.parse(j['amount'].toString()),
      );
}

class Invoice {
  final String id;
  final String type;
  final String status;
  final String? billingMonth;
  final double totalAmount;
  final String? publishedAt;
  final String createdAt;
  final String unitName;
  final String tenantName;
  // detail fields
  final double? rentAmount;
  final double? waterAmount;
  final double? electricityAmount;
  final double? depositAmount;
  final List<LineItem> lineItems;
  final Map<String, dynamic>? payment;
  final Map<String, dynamic>? receipt;

  const Invoice({
    required this.id,
    required this.type,
    required this.status,
    this.billingMonth,
    required this.totalAmount,
    this.publishedAt,
    required this.createdAt,
    required this.unitName,
    required this.tenantName,
    this.rentAmount,
    this.waterAmount,
    this.electricityAmount,
    this.depositAmount,
    this.lineItems = const [],
    this.payment,
    this.receipt,
  });

  factory Invoice.fromJson(Map<String, dynamic> j) => Invoice(
        id: j['id'] as String,
        type: j['type'] as String,
        status: j['status'] as String,
        billingMonth: j['billing_month'] as String?,
        totalAmount: double.parse(j['total_amount'].toString()),
        publishedAt: j['published_at'] as String?,
        createdAt: j['created_at'] as String,
        unitName: j['unit_name'] as String? ?? '',
        tenantName: j['tenant_name'] as String? ?? '',
        rentAmount: j['rent_amount'] != null ? double.parse(j['rent_amount'].toString()) : null,
        waterAmount: j['water_amount'] != null ? double.parse(j['water_amount'].toString()) : null,
        electricityAmount: j['electricity_amount'] != null ? double.parse(j['electricity_amount'].toString()) : null,
        depositAmount: j['deposit_amount'] != null ? double.parse(j['deposit_amount'].toString()) : null,
        lineItems: j['line_items'] != null
            ? (j['line_items'] as List).map((e) => LineItem.fromJson(e as Map<String, dynamic>)).toList()
            : [],
        payment: j['payment'] as Map<String, dynamic>?,
        receipt: j['receipt'] as Map<String, dynamic>?,
      );

  bool get canPay => status == 'published' && payment == null;
  bool get isPaid => status == 'paid';
  bool get isPendingVerification => payment?['status'] == 'pending_verification';
}
