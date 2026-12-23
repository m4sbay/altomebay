-- Independent of financial tables. Never run from a request or build.
CREATE TABLE price_catalog_state (
 id INTEGER PRIMARY KEY CHECK (id=1), version INTEGER NOT NULL DEFAULT 0,
 imported_at TIMESTAMPTZ, source_backup TEXT
);
INSERT INTO price_catalog_state(id) VALUES(1);
CREATE TABLE price_catalog_products (
 code TEXT PRIMARY KEY CHECK(length(code) BETWEEN 1 AND 120),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 300)
);
CREATE TABLE price_catalog_units (
 product_code TEXT NOT NULL REFERENCES price_catalog_products(code),
 unit_key TEXT NOT NULL, unit TEXT NOT NULL, barcode TEXT,
 sale NUMERIC(24,6) NOT NULL CHECK(sale>=0), cost NUMERIC(24,6) NOT NULL CHECK(cost>=0),
 warning TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(product_code,unit_key)
);
CREATE INDEX price_catalog_barcode ON price_catalog_units(barcode) WHERE barcode IS NOT NULL;
CREATE TABLE price_import_batches (
 id UUID PRIMARY KEY, owner TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,
 filename TEXT NOT NULL, digest TEXT NOT NULL, base_version INTEGER NOT NULL,
 payload JSONB, summary JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+INTERVAL '24 hours', applied_at TIMESTAMPTZ
);
CREATE INDEX price_import_expiry ON price_import_batches(expires_at);
