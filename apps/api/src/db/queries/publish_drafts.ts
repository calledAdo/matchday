export const recordSignature = 'UPDATE publish_drafts SET signature=$2 WHERE id=$1';

export const byId = 'SELECT * FROM publish_drafts WHERE id=$1';

export const insertDraft = "INSERT INTO publish_drafts VALUES($1,$2,$3,$4,$5,$6,least(now()+interval '90 seconds',$7::timestamptz),null)";
