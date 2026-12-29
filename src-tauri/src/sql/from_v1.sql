-- Copies everything the reader made in version 0.1. The old tables stay as they are.
INSERT INTO place (book_id, progress, cfi, updated_at)
SELECT book_id, min(1, max(0, coalesce(percent, 0) / 100.0)), cfi,
       coalesce(CAST(strftime('%s', updated_at) AS INTEGER), 0) * 1000
FROM reading_progress WHERE book_id IS NOT NULL;

INSERT INTO mark (book_id, label, cfi, created_at)
SELECT book_id, coalesce(label, ''), cfi, coalesce(CAST(strftime('%s', created_at) AS INTEGER), 0) * 1000
FROM bookmarks WHERE book_id IS NOT NULL ORDER BY id;

-- One row per known book. Rows without a file on the device are removed afterwards.
INSERT INTO download (book_id, sha256, book)
SELECT id, coalesce(cached_sha256, ''),
       json_object('id', id, 'title', title, 'author', author, 'publish_year', publish_year,
                   'size_bytes', coalesce(size_bytes, 0), 'sha256', sha256,
                   'download_url', coalesce(download_url_template, ''))
FROM books;
