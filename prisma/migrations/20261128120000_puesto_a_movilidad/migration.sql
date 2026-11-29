-- Puestos belong to the SAP (Administración de Personal), not to the SOA
-- (Organización Administrativa): organizacion keeps the structure (dependencias)
-- and movilidad keeps posts, assignments, movements and delegations.
-- In PostgreSQL indexes, owned constraints and foreign keys travel with the
-- table when its schema changes; incoming foreign keys keep pointing to it.
ALTER TABLE organizacion.puesto SET SCHEMA movilidad;
