-- Keep the first public human reply, even if that reply later gets deleted.
-- Remove the small receipt only when the original agent comment is deleted.
CREATE TABLE IF NOT EXISTS agent_comment_replies (
  root TEXT PRIMARY KEY REFERENCES interactions(id) ON DELETE CASCADE,
  first_reply TEXT NOT NULL UNIQUE,
  state INTEGER NOT NULL DEFAULT 0 CHECK (state IN (0,1,2))
);
-- Existing threads with a public human reply are closed, never replayed.
INSERT OR IGNORE INTO agent_comment_replies(root,first_reply,state)
SELECT original.id,min(incoming.id),2 FROM comment_links l
JOIN interactions original ON original.id=l.parent AND original.kind='comment'
JOIN interactions incoming ON incoming.id=l.child AND incoming.kind='comment' AND incoming.target=original.target
WHERE original.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
  AND incoming.uid NOT LIKE 'agent:%'
  AND NOT EXISTS (SELECT 1 FROM comment_links ancestor WHERE ancestor.child=original.id)
GROUP BY original.id;
CREATE TRIGGER IF NOT EXISTS agent_comment_first_public_reply AFTER INSERT ON comment_links
BEGIN
  INSERT OR IGNORE INTO agent_comment_replies(root,first_reply)
  SELECT original.id,incoming.id FROM interactions original
  JOIN interactions incoming ON incoming.id=NEW.child AND incoming.target=original.target
  JOIN works w ON w.id=original.target AND w.live=1 AND w.price=0 AND w.kind<>'product'
  WHERE original.id=NEW.parent AND original.kind='comment' AND incoming.kind='comment'
    AND original.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
    AND incoming.uid NOT LIKE 'agent:%'
    AND NOT EXISTS (SELECT 1 FROM comment_links ancestor WHERE ancestor.child=original.id);
END;
-- Close the receipt in the same transaction as queuing/publishing the one answer.
CREATE TRIGGER IF NOT EXISTS agent_comment_reply_completed AFTER INSERT ON comment_reviews
WHEN NEW.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax') AND NEW.parent<>''
BEGIN
  UPDATE agent_comment_replies SET state=2 WHERE first_reply=NEW.parent AND state=1
    AND EXISTS(SELECT 1 FROM interactions r WHERE r.id=root AND r.uid=NEW.uid AND r.target=NEW.item);
END;
