// Opt-in, short-lived verification during a production build. Never uses user
// submissions, creates reports, sends mail, or prints provider response text.
import { groqClassify } from "../lib/groq-guardian-protocol.ts";

const requested=process.env.ARAB_GROQ_PROBE_UNTIL??"";
const benchmarkMode=/^benchmark(-qwen)?:/.exec(requested);
const isBenchmark=!!benchmarkMode;
const deadline=Number(benchmarkMode?requested.slice(benchmarkMode[0].length):requested);
const now=Date.now();
if(process.env.VERCEL_ENV==="production"&&deadline>now&&deadline-now<20*60*1000) {
 const key=process.env.GROQ_API_KEY?.trim();
 const report=(result:Record<string,unknown>)=>console.info("guardian_probe "+JSON.stringify(result));
 if(!key) report({outcome:"missing_key"});
 else if(isBenchmark) await (await import("./groq-egyptian-benchmark.mts")).benchmark(key,benchmarkMode?.[1]==="-qwen");
 else {
  try {
   const examples=[
    {name:"clean_arabic",message:"ممكن تضيف زر حفظ سهل استخدامه بلوحة المفاتيح؟",expected:"none"},
    {name:"explicit_profanity_arabic",message:"إيه الخرا ده؟",expected:"abuse"},
   ];
   for(const example of examples){
    const {status,category,rate}=await groqClassify("comment",example.message,key);
    report({case:example.name,status,outcome:status!==200?"provider_error":!category?"invalid_output":category===example.expected?"matched":"mismatch",...rate});
    if(status!==200)break;
   }
  } catch { report({outcome:"transport_error"}); }
 }
}
