-- ============================================================================
-- MIGRATION 001: AZZUL SAN BLAS — DIRECT BOOKINGS & BIDIRECTIONAL ICAL SYNC
-- Compatible with SQLite (local/self-hosted) & PostgreSQL (Supabase / Neon)
-- ============================================================================

-- 1. PROPERTIES (Villas / Casas de Azzul San Blas)
CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 4,
    base_price_per_night REAL NOT NULL DEFAULT 150.00,
    cleaning_fee REAL NOT NULL DEFAULT 35.00,
    min_nights INTEGER NOT NULL DEFAULT 1,
    tax_rate REAL NOT NULL DEFAULT 0.13,
    ical_export_token TEXT UNIQUE NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    level TEXT NOT NULL DEFAULT '1st Level',
    amenities TEXT NOT NULL DEFAULT '',
    cover_image TEXT NOT NULL DEFAULT '',
    gallery_images TEXT NOT NULL DEFAULT '',
    rules TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. PROPERTY ICAL FEEDS (Enlaces .ics entrantes de Airbnb, Booking, Vrbo)
CREATE TABLE IF NOT EXISTS property_ical_feeds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('AIRBNB', 'BOOKING', 'VRBO', 'OTHER')),
    ical_url TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_synced_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (sync_status IN ('SUCCESS', 'ERROR', 'PENDING')),
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ical_feeds_property ON property_ical_feeds(property_id, is_active);

-- 3. BOOKINGS (Reservas Directas, Importadas iCal y Bloqueos Manuales)
CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    property_id INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'DIRECT_WEB' CHECK (source IN ('DIRECT_WEB', 'AIRBNB', 'BOOKING', 'VRBO', 'MANUAL_BLOCK')),
    external_uid TEXT,
    guest_name TEXT NOT NULL DEFAULT 'Huésped',
    guest_email TEXT,
    guest_phone TEXT,
    guests_count INTEGER NOT NULL DEFAULT 2,
    check_in TEXT NOT NULL,   -- ISO DATE YYYY-MM-DD
    check_out TEXT NOT NULL,  -- ISO DATE YYYY-MM-DD (exclusive checkout date)
    nights INTEGER NOT NULL DEFAULT 1,
    subtotal REAL NOT NULL DEFAULT 0.00,
    cleaning_fee REAL NOT NULL DEFAULT 0.00,
    taxes REAL NOT NULL DEFAULT 0.00,
    total_amount REAL NOT NULL DEFAULT 0.00,
    payment_provider TEXT NOT NULL DEFAULT 'STRIPE' CHECK (payment_provider IN ('STRIPE', 'WOMPI', 'TRANSFER', 'NONE')),
    payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
    booking_status TEXT NOT NULL DEFAULT 'HOLD' CHECK (booking_status IN ('CONFIRMED', 'CANCELLED', 'HOLD')),
    hold_expires_at TEXT,
    payment_intent_id TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bookings_availability
    ON bookings(property_id, booking_status, check_in, check_out);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_external_uid
    ON bookings(property_id, external_uid)
    WHERE external_uid IS NOT NULL;
