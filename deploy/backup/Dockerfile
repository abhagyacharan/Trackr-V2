# Nightly encrypted backup: pg_dump | age | rclone. Same Postgres major as the db service.
FROM postgres:17-alpine
RUN apk add --no-cache age rclone supercronic bash tzdata
COPY backup.sh restore.sh /usr/local/bin/
COPY crontab /etc/trackr-crontab
RUN chmod 0755 /usr/local/bin/backup.sh /usr/local/bin/restore.sh
ENV TZ=UTC RCLONE_LOG_LEVEL=ERROR
# Runs as root inside the container: it only needs network access and holds no data.
ENTRYPOINT []
CMD ["supercronic", "/etc/trackr-crontab"]
