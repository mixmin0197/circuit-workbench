// Same exact device tag may be drawn at several places. Never merge distinct tags.
export function materializeCandidate(project,candidateId,type,create){
 const c=project.traceDraft?.candidates.find(c=>c.id===candidateId);if(!c)throw Error('未找到候选');
 const assembly=type==='motorBreaker',regions=assembly?project.traceDraft.candidates.filter(x=>x.code===c.code):[c];
 let component=assembly?project.components.find(x=>x.type===type&&x.tag===c.code):null;
 if(!component){const anchor=regions.reduce((a,b)=>a.y<=b.y?a:b);component=create(type,anchor.x,anchor.y,project.components);component.tag=c.code;component.description=assembly?'同一电动机保护断路器：主触头、保护机构、13–14/21–22辅助触点联动':c.kind+'（人工确认类型；请核对端子）';project.components.push(component);}
 component.sourceRegions=[...(component.sourceRegions||[]),...regions.filter(r=>!component.sourceRegions?.some(s=>s.id===r.id)).map(r=>({id:r.id,x:r.x,y:r.y,code:r.code,kind:r.kind}))];
 for(const r of regions){r.converted=true;r.componentId=component.id;}
 return component;
}
