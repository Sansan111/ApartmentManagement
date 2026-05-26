import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:tenant_app/main.dart' as app;
import 'package:tenant_app/core/theme/app_theme.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Full E2E flow: login → all tabs → details → profile',
      (tester) async {
    app.main();
    await tester.pumpAndSettle(const Duration(seconds: 4));

    // ── 1. Handle login if on login screen ───────────────────────
    if (find.text('Sign In').evaluate().isNotEmpty) {
      // Verify Ember Studio login design
      expect(find.text('Tenant Portal'), findsOneWidget);

      final scaffold =
          tester.widget<Scaffold>(find.byType(Scaffold).first);
      expect(scaffold.backgroundColor, AppTheme.background,
          reason: 'Login must use warm #FAFAF9 background');

      // Theme primary must be terracotta — check via a Scaffold context
      // (Theme.of must be called on a descendant, not MaterialApp itself)
      final scaffoldCtx =
          tester.element(find.byType(Scaffold).first);
      expect(Theme.of(scaffoldCtx).colorScheme.primary, AppTheme.primary,
          reason: 'Primary color must be terracotta #C2410C');

      await binding.takeScreenshot('01-login');

      await tester.enterText(
          find.byType(TextFormField).at(0), 'navathon@gmail.com');
      await tester.pumpAndSettle();
      await tester.enterText(
          find.byType(TextFormField).at(1), 'test1234');
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Sign In'));
      await tester.pumpAndSettle(const Duration(seconds: 6));
    }

    // ── 2. Invoices (home) screen ────────────────────────────────
    await tester.pumpAndSettle(const Duration(seconds: 2));
    expect(find.text('Invoices'), findsAtLeastNWidgets(1));

    // Theme AppBarTheme must use warm white
    final homeCtx = tester.element(find.byType(Scaffold).first);
    final homeTheme = Theme.of(homeCtx);
    expect(homeTheme.appBarTheme.backgroundColor, AppTheme.background,
        reason: 'AppBarTheme must use warm #FAFAF9, not blue');

    // Theme scaffold background must be warm white
    expect(homeTheme.scaffoldBackgroundColor, AppTheme.background,
        reason: 'Scaffold background must be warm #FAFAF9');

    await binding.takeScreenshot('02-invoices');

    // ── 3. Invoice detail ────────────────────────────────────────
    final invoiceCards = find.byType(Card);
    if (invoiceCards.evaluate().isNotEmpty) {
      await tester.tap(invoiceCards.first);
      await tester.pumpAndSettle(const Duration(seconds: 3));
      expect(find.text('Invoice Details'), findsOneWidget);
      await binding.takeScreenshot('03-invoice-detail');
      await tester.pageBack();
      await tester.pumpAndSettle();
    }

    // ── 4. Maintenance tab ───────────────────────────────────────
    await tester.tap(find.text('Maintenance').last);
    await tester.pumpAndSettle(const Duration(seconds: 3));
    await binding.takeScreenshot('04-maintenance');

    final maintCards = find.byType(Card);
    if (maintCards.evaluate().isNotEmpty) {
      await tester.tap(maintCards.first);
      await tester.pumpAndSettle(const Duration(seconds: 3));
      expect(find.text('Maintenance Request'), findsOneWidget);
      await binding.takeScreenshot('05-maintenance-detail');
      await tester.pageBack();
      await tester.pumpAndSettle();
    }

    final fab = find.byType(FloatingActionButton);
    if (fab.evaluate().isNotEmpty) {
      await tester.tap(fab.first);
      await tester.pumpAndSettle(const Duration(seconds: 2));
      expect(find.text('Report Issue'), findsOneWidget);
      await binding.takeScreenshot('06-create-maintenance');
      await tester.pageBack();
      await tester.pumpAndSettle();
    }

    // ── 5. Chat tab ──────────────────────────────────────────────
    await tester.tap(find.text('Chat'));
    await tester.pumpAndSettle(const Duration(seconds: 4));
    await binding.takeScreenshot('07-chat');

    // ── 6. Notices tab ───────────────────────────────────────────
    await tester.tap(find.text('Notices'));
    await tester.pumpAndSettle(const Duration(seconds: 3));
    await binding.takeScreenshot('08-notices');

    // ── 7. Parcels tab ───────────────────────────────────────────
    await tester.tap(find.text('Parcels'));
    await tester.pumpAndSettle(const Duration(seconds: 3));
    await binding.takeScreenshot('09-parcels');

    // ── 8. Profile screen ────────────────────────────────────────
    await tester.tap(find.byIcon(Icons.person_outline));
    await tester.pumpAndSettle(const Duration(seconds: 2));
    expect(find.text('Profile'), findsAtLeastNWidgets(1));

    // Verify profile avatar uses terracotta
    final profileCtx = tester.element(find.byType(Scaffold).last);
    expect(Theme.of(profileCtx).colorScheme.primary, AppTheme.primary);

    await binding.takeScreenshot('10-profile');
  });
}
