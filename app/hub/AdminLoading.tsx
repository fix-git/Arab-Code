import "./admin-dashboard.css";

export type AdminLoadingVariant = "analytics" | "overview" | "rows" | "accounts" | "dossier" | "health" | "database" |
  "works" | "reports" | "appeals" | "audit" | "mail" | "featured";
type Form = "stat"|"row"|"health"|"message"|"timeline"|"table"|"field";

function Bone({shape="text"}:{shape?:"shape"|"lead"|"text"|"short"|"ring"|"meter"}) {
  return <i className={"ac-admin-ghost-"+shape}/>;
}
function Tiles({count,variant}:{count:number;variant:Form}) {
  return <>{Array.from({length:count},(_,i)=><div className={"ac-box ac-admin-ghost-tile ac-admin-ghost-"+variant} key={i}>
    {!["field","table"].includes(variant)&&<Bone shape="shape"/>}
    <div className="ac-admin-ghost-lines"><Bone shape="lead"/><Bone/><Bone shape="short"/></div>
    {["health","message","stat","field"].includes(variant)&&<Bone shape="meter"/>}
  </div>)}</>;
}

function AnalyticsGhost() {
  return <>
    <div className="ac-admin-chart-grid ac-admin-ghost-charts">
      <div className="ac-box ac-admin-chart"><Bone shape="lead"/>
        <div className="ac-admin-ghost-split"><Bone shape="ring"/><div className="ac-admin-ghost-lines"><Bone/><Bone/><Bone shape="short"/></div></div>
      </div>
      <div className="ac-box ac-admin-chart"><Bone shape="lead"/><Bone shape="meter"/><Bone/></div>
    </div>
    <div className="ac-box ac-admin-ghost-activity">
      <Bone shape="lead" />
      <div>{Array.from({length:7},(_,i)=><Bone shape="meter" key={i}/>)}</div>
      <Bone shape="short" />
    </div>
  </>;
}

export function AdminLoading({en,variant="rows"}:{en:boolean;variant?:AdminLoadingVariant}) {
  return <div className="ac-admin-loading" role="status" data-skeleton={variant}
    aria-label={en?"Loading section data":"جارٍ تحميل بيانات القسم"}>
    <div aria-hidden="true">
      {variant==="overview" ? <>
        <div className="ac-admin-summary-skeleton"><Tiles count={3} variant="stat"/></div>
        <div className="ac-admin-queue ac-admin-ghost-charts"><Tiles count={3} variant="stat"/></div>
        <AnalyticsGhost/>
      </> : variant==="analytics" ? <AnalyticsGhost/> : variant==="dossier" ? <>
        <Tiles count={1} variant="message"/>
        <div className="ac-admin-dossier-grid ac-admin-ghost-charts"><Tiles count={4} variant="row"/></div>
      </> : variant==="health" || variant==="database" ? <>
        <div className="ac-admin-health-ghost"><Tiles count={3} variant="health"/></div>
        {variant==="database"&&<div className="ac-admin-ghost-rows"><Tiles count={3} variant="table"/></div>}
      </> : variant==="mail" ? <div className="ac-admin-ghost-form"><Tiles count={2} variant="field"/></div>
        : <div className={"ac-admin-ghost-rows ac-admin-ghost-"+variant+"-list"}>
          {variant==="reports"&&<Tiles count={1} variant="field"/>}
          <Tiles count={variant==="accounts"?3:variant==="audit"?4:2}
            variant={variant==="audit"?"timeline":["works","reports","appeals","featured"].includes(variant)?"message":"row"}/>
        </div>}
    </div>
  </div>;
}

export function AdminPageLoading({en}:{en:boolean}) {
  return <main className="ac ac-admin-arrival">
    <div className="ac-box ac-admin-arrival-bar" aria-hidden="true"><i/><i/><i/></div>
    <AdminLoading en={en} variant="overview"/>
  </main>;
}
