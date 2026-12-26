-- Story vidéo sans compression : le sac accepte jusqu'à 50 Mo et le format iPhone (.mov)
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg']
where id = 'videos-publications';
