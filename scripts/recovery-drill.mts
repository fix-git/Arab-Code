import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import sharp from "sharp";

// Disposable recovery drill only; no environment/credential reads or network.
const root=await mkdtemp(join(tmpdir(),"arab-recovery-drill-"));
const live=new DatabaseSync(":memory:");
try {
  const schema=await readFile(new URL("../db/schema.sql",import.meta.url),"utf8");
  live.exec(schema);
  const photo="a".repeat(32),logo="b".repeat(32);
  live.exec("INSERT INTO users(id,provider,subject_key,profile_box,email_verified) VALUES('fixture','google','fixture','sealed-fixture',1);");
  live.exec("INSERT INTO creators(uid,handle) VALUES('fixture','recovery-fixture');");
  live.prepare("INSERT INTO profile_images(uid,slot,url,delete_box) VALUES('fixture','avatar',?,'fixture')").run("/api/profile/photo/"+photo);
  live.exec("INSERT INTO oauth_clients(id,owner_uid,name,redirect_uri,secret_hash) VALUES('testapp','fixture','Drill','https://example.invalid/callback','fixture');");
  live.prepare("INSERT INTO oauth_app_logos(client_id,image_id,color) VALUES('testapp',?,'#4d785a')").run(logo);

  const assets=join(root,"assets"),savedDb=join(root,"snapshot.sqlite");
  await mkdir(assets,{mode:0o700});
  const digest=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
  const inventory=new Map<string,string>();
  for(const id of [photo,logo]){
    const value=await sharp({create:{width:16,height:16,channels:3,background:id===photo?"#b45543":"#094988"}}).webp().toBuffer();
    const key=id+".webp";
    await writeFile(join(assets,key),value,{mode:0o600,flag:"wx"});
    inventory.set(key,digest(value));
  }
  await backup(live,savedDb);
  live.exec("DELETE FROM oauth_app_logos; DELETE FROM profile_images;"); // fixture, not restored in place

  const restored=new DatabaseSync(savedDb,{readOnly:true});
  try {
    assert.equal(restored.prepare("PRAGMA integrity_check").get()?.integrity_check,"ok");
    assert.equal(restored.prepare("PRAGMA foreign_key_check").all().length,0);
    const refs=restored.prepare("SELECT substr(url,length('/api/profile/photo/')+1) id FROM profile_images UNION SELECT image_id FROM oauth_app_logos WHERE image_id IS NOT NULL").all();
    const keys=refs.map(row=>String(row.id)+".webp").sort();
    assert.deepEqual(keys,(await readdir(assets)).sort());
    for(const key of keys){
      assert.match(key,/^[A-Za-z0-9_-]{32}\.webp$/);
      const image=await readFile(join(assets,key));
      assert.equal(digest(image),inventory.get(key));
      assert.equal((await sharp(image).metadata()).format,"webp");
    }
    assert.equal(restored.prepare("SELECT color FROM oauth_app_logos WHERE client_id='testapp'").get()?.color,"#4d785a");
  }finally{restored.close();}
  console.log("PASS isolated restore drill: SQLite integrity and foreign keys, profile/avatar and OAuth logo objects, checksums and badge metadata.");
}finally{
  live.close();
  await rm(root,{recursive:true,force:true});
}
