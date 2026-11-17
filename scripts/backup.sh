#!/usr/bin/env bash
# Automated Database & Client Attachment Backup Script for Dell PowerEdge R750
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
RETENTION_DAYS=30

mkdir -p "$BACKUP_DIR"

echo "[DevFlow Backup] Dumping PostgreSQL database..."
docker exec devflow-postgres pg_dump -U devflow -F c devflow > "$BACKUP_DIR/devflow_db_${TIMESTAMP}.dump"

if [ -d "./data/uploads" ]; then
  echo "[DevFlow Backup] Archiving client portal attachments..."
  tar -czf "$BACKUP_DIR/devflow_uploads_${TIMESTAMP}.tar.gz" ./data/uploads
fi

echo "[DevFlow Backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f -mtime +${RETENTION_DAYS} -delete

echo "[DevFlow Backup] Completed successfully: $BACKUP_DIR/devflow_db_${TIMESTAMP}.dump"
