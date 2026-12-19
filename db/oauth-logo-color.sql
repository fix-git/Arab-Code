-- Apply once before deploying the color picker.
ALTER TABLE oauth_app_logos ADD COLUMN color TEXT NOT NULL DEFAULT ''
 CHECK(color='' OR (length(color)=7 AND substr(color,1,1)='#' AND substr(color,2) NOT GLOB '*[^0-9a-f]*'));
