-- Someone who once said stop has ticked the offers box again. Staff call before anything is switched back on.
ALTER TABLE follow_ups DROP CONSTRAINT IF EXISTS follow_ups_reason_check;
ALTER TABLE follow_ups ADD CONSTRAINT follow_ups_reason_check CHECK (reason IN ('missed_visit', 'not_chosen', 'moved_out', 'quiet_enquiry', 'asked_again'));
