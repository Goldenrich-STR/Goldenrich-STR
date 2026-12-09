import '../models/property_model.dart';

/// Full address only for a signed-in guest; otherwise the area (city, state).
String visibleAddress(PropertyModel p, {required bool loggedIn}) =>
    (loggedIn ? [p.address, p.city, p.state] : [p.city, p.state])
        .where((e) => e.trim().isNotEmpty)
        .join(', ');
