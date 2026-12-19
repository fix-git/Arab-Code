import "./admin-dashboard.css";

export type AdminLoadingVariant = "overview" | "rows" | "accounts" | "dossier" | "health";

function Tiles({count,variant}:{count:number;variant:"stat"|"row"|"health"}) {
  return <>{Array.from({length:count},(_,i)=><div className={"ac-box ac-admin-ghost-tile ac-admin-ghost-"+variant} key={i}>
    <i className="ac-admin-ghost-shape"/><i className="ac-admin-ghost-lead"/><i className="ac-admin-ghost-text"/>
  </div>)}</>;
}

export function AdminLoading({en,variant="rows"}:{en:boolean;variant?:AdminLoadingVariant}) {
  return <div className="ac-admin-loading" role="status" aria-label={en?"Loading section data":"جارٍ تحميل بيانات القسم"}>
    <div aria-hidden="true">
      {variant==="overview" ? <>
        <div className="ac-admin-queue"><Tiles count={3} variant="stat"/></div>
        <div className="ac-admin-chart-grid ac-admin-ghost-charts">
          <div className="ac-box ac-admin-chart"><i className="ac-admin-ghost-lead"/>
            <div className="ac-admin-ghost-split"><i className="ac-admin-ghost-ring"/><i className="ac-admin-ghost-text"/></div></div>
          <div className="ac-box ac-admin-chart"><i className="ac-admin-ghost-lead"/><i className="ac-admin-ghost-meter"/><i className="ac-admin-ghost-text"/></div>
        </div>
      </> : variant==="dossier" ? <>
        <Tiles count={1} variant="row"/>
        <div className="ac-admin-dossier-grid ac-admin-ghost-charts"><Tiles count={4} variant="row"/></div>
      </> : variant==="health" ? <div className="ac-admin-health-ghost"><Tiles count={3} variant="health"/></div>
        : <div className="ac-admin-ghost-rows"><Tiles count={variant==="accounts"?4:3} variant="row"/></div>}
    </div>
  </div>;
}

export function AdminPageLoading({en}:{en:boolean}) {
  return <main className="ac ac-admin-arrival">
    <div className="ac-box ac-admin-arrival-bar" aria-hidden="true"><i/><i/><i/></div>
    <AdminLoading en={en} variant="overview"/>
  </main>;
}
