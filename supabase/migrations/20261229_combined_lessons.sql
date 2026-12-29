-- A lesson with more riders than its instructors normally take (10 each) asks
-- who else taught. The one accepted exception: an instructor did not arrive and
-- the groups were combined. Recorded here so it is not asked again.
alter table class_sessions add column if not exists is_combined boolean not null default false;
