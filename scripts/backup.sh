#!/usr/bin/env bash
# Automated Database & Attachment Backup Script for AIS (/opt/ais)
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
DB_CONTAINER="${DB_CONTAINER:-ais-postgres}"
DB_USER="${DB_USER:-ais}"
DB_NAME="${DB_NAME:-ais}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
RETENTION_DAYS=30

mkdir -p "$BACKUP_DIR"

echo "[AIS Backup] Dumping PostgreSQL database..."
docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -F c "$DB_NAME" > "$BACKUP_DIR/ais_db_${TIMESTAMP}.dump"

if [ -d "./data/uploads" ]; then
  echo "[AIS Backup] Archiving portal attachments..."
  tar -czf "$BACKUP_DIR/ais_uploads_${TIMESTAMP}.tar.gz" ./data/uploads
fi

echo "[AIS Backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f -mtime +${RETENTION_DAYS} -delete

echo "[AIS Backup] Completed successfully: $BACKUP_DIR/ais_db_${TIMESTAMP}.dump"
