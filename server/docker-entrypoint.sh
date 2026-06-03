#!/bin/sh
set -e

# Create uploads directory if it doesn't exist and set proper permissions
if [ ! -d "/usr/src/app/uploads" ]; then
    mkdir -p /usr/src/app/uploads
fi

# Ensure the directory is owned by nodejs user (UID 1001)
chown -R nodejs:nodejs /usr/src/app/uploads
chmod -R 755 /usr/src/app/uploads

# Switch to nodejs user and run the application
exec su-exec nodejs "$@"
