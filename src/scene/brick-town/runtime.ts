import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js';
import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { Scene } from '@babylonjs/core/scene.js';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
// Scene.pick is an optional Babylon extension; this side-effect registration is
// required after switching from the barrel import to tree-shaken modules.
import '@babylonjs/core/Culling/ray.js';
import type { PickingInfo } from '@babylonjs/core/Collisions/pickingInfo.js';
import { BOARD, buildWorld, randomFor } from './world';
import { buildCompanionHouse, buildFeature, buildFriendHut, buildHamletGazebo, type CompanionGlowEntry } from './features';
import { buildDiaryBoard, buildDiaryMonthMarker } from './diary';
import { buildHouse, FLOOR_HEIGHT, GROUND_Y } from './buildings';
import { buildMinifig, poseMinifig } from './minifig';
import { addNightVisitor, createLife, pokeCitizen, tickLife } from './life';
import { weatherIsPrecipitating } from '../../data/town-weather';
import { blendTownDaylight, daylightStep, getTownDaylight } from '../../data/town-daylight';
import { SEASON_PROFILES } from '../../data/town-seasons';
import {
  CHAT_DUETS,
  chatterForPost,
  GUARD_CHASE_LINE,
  HOP_LINES,
  POKE_LINES,
  POSTMAN_LINES,
  THIEF_ESCAPE_LINES,
} from '../../data/town-chatter';
import { createSeasonController } from './seasons';
import { createWeatherController } from './weather';
import { attachTownWaterShader } from './water-shader';
import { createTownAtmosphere, type AtmosphereArcSpec } from './atmosphere';
import { createPostNoticeProjector } from './post-notices';
import type { PostNoticeFrame } from '../../data/town-post-notices';
import type { TownLayout } from '../../data/town-layout';
import { clampToTownTerrain, townTerrainBounds } from '../../data/town-outline';
import type {
  ChatterBubbleItem,
  ChatterBubbleKind,
  TownCameraPose,
  TownPostSummary,
  TownQualityMode,
  TownSceneProps,
  TownTarget,
  TownWeatherMode,
} from './types';
import { targetVisualState, stepGlass, targetKey, type TownInteractiveBuilding, type TownInteractiveTarget } from './interaction';
import { ARTICLE_FOCUS_MS, ARTICLE_FOCUS_ZOOM, clampToPanBounds, getArticleFocusPose, getCameraPanBounds, getDragPanDelta } from './view';
import { configureTownEdgeShadows, edgeCloseAmount, TownEdgeField, TownEdgeMaterial, townEdgeState, worldEdgeVisibility } from './edge-reveal';
import { TownFocusMaterial } from './focus-material';

export type SceneState = Pick<
  TownSceneProps,
  | 'target'
  | 'diaryMode'
  | 'matchingPostIds'
  | 'newPostIds'
  | 'guidePostId'
  | 'arcSource'
  | 'relatedPostIds'
  | 'tourPostIds'
  | 'hotPostIds'
  | 'readPostIds'
  | 'chatterEnabled'
  | 'colorMode'
  | 'reducedMotion'
  | 'season'
  | 'weatherMode'
  | 'qualityMode'
> & {
  posts?: readonly TownPostSummary[];
};
export type SceneCallbacks = Pick<TownSceneProps,'onHoverTarget'|'onResolveTargetAnchor'|'onSelectTarget'|'onSelectEmpty'|'onTownExplored'> & {
  onResolveNewPostAnchors?: (frame: PostNoticeFrame) => void;
  onChatterFrame?: (items: ChatterBubbleItem[]) => void;
};
const color=(hex:string)=>Color3.FromHexString(hex);
// Discover desktop AO while React hydrates, not after scene construction. Its
// prepass can arrive before the first render rather than invalidating already
// compiled PBR materials later. Mobile never fetches this optional pipeline.
const contactShadowModule=typeof window!=='undefined'&&window.innerWidth>=720
  ? import('./desktop-pipeline').catch(()=>undefined)
  : undefined;

export function mountBrickTown(canvas:HTMLCanvasElement,layout:TownLayout,initial:SceneState & Pick<TownSceneProps,'initialCamera'>,callbacks:()=>SceneCallbacks,onFirstFrame?:()=>void) {
  const buildStarted=performance.now();
  const mobile=window.matchMedia('(max-width: 720px)').matches;
  const engine=new Engine(canvas,true,{stencil:true,preserveDrawingBuffer:false,powerPreference:'default'});
  let qualityMode: TownQualityMode = initial.qualityMode ?? 'standard';
  const setResolution = (mode: TownQualityMode) => {
    const dpr = window.devicePixelRatio || 1;
    const standard = Math.min(dpr, mobile ? 1 : 1.25);
    const ratio = mode === 'high' ? Math.min(2, Math.max(1.5, dpr)) : standard;
    engine.setHardwareScalingLevel(1 / ratio);
  };
  setResolution(qualityMode);
  canvas.dataset.qualityMode = qualityMode;
  let disposed=false;
  let paused=false;
  let inView=true,visible=!document.hidden,lastFrame=0,renderBurst=8;
  let weatherWakeTimer:number|undefined;
  // Reduced-motion towns are visually static. Wake a short settling burst only
  // for changes, rather than continuously redrawing the identical GPU frame.
  function requestDraw() {
    if(disposed||paused)return;
    window.clearTimeout(weatherWakeTimer);weatherWakeTimer=undefined;
    renderBurst=8;
    if(inView&&visible){canvas.dataset.renderLoop='active';engine.runRenderLoop(render);}
  }
  engine.onContextRestoredObservable.add(requestDraw);
  const scene=new Scene(engine);
  // Our throttled pointer handlers own the cursor; Babylon resets it on every move.
  scene.doNotHandleCursors=true;
  // Picking is handled explicitly below, with throttling and gesture detection.
  scene.skipPointerMovePicking=true;scene.skipPointerDownPicking=true;scene.skipPointerUpPicking=true;
  scene.blockMaterialDirtyMechanism=true;
  scene.clearColor=Color4.FromHexString('#ffffffff');
  scene.imageProcessingConfiguration.toneMappingEnabled=true;
  scene.imageProcessingConfiguration.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.contrast=1.09;
  const saved=initial.initialCamera;
  const camera=new ArcRotateCamera('diorama-camera',Math.PI*0.68,0.96,36,new Vector3(saved?.x??0,saved?.y??0.2,saved?.z??0),scene);
  camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
  camera.minZ=0.1;camera.maxZ=160;
  // Deliberate fixed composition keeps the article frontage readable. Zoom is
  // explicit; a click/touch never gets confused with an orbit gesture.
  const defaultZoom=mobile?1:1.9;
  const clampZoom=(value:number)=>Math.max(0.75,Math.min(2.6,value));
  let zoom=clampZoom(saved?.zoom??defaultZoom);
  const getCameraPose=():TownCameraPose=>({x:camera.target.x,y:camera.target.y,z:camera.target.z,zoom});
  const edgeState=window.matchMedia('(max-width: 720px)').matches?undefined:townEdgeState(scene);
  const clampCameraTarget=()=>{
    const panBounds=getCameraPanBounds(
      townTerrainBounds,camera.alpha,camera.beta,
      camera.orthoRight!-camera.orthoLeft!,camera.orthoTop!-camera.orthoBottom!,
    );
    const clamped=clampToTownTerrain(clampToPanBounds(camera.target,panBounds));
    camera.target.x=clamped.x;camera.target.z=clamped.z;
  };
  let fittedWidth=0;
  const fit=(preserveView=false)=>{
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    if(mobile&&preserveView&&width===fittedWidth){
      // Browser chrome can resize the viewport when returning from system settings.
      // Extend/crop the bottom, keeping world scale and the top of the map fixed.
      const perPixel=(camera.orthoRight!-camera.orthoLeft!)/width;
      camera.orthoBottom=camera.orthoTop!-height*perPixel;
    }else{
      const aspect=width/height;
      const span=(mobile?34:Math.max(37,54/aspect))/zoom;
      camera.orthoTop=span/2;camera.orthoBottom=-span/2;
      camera.orthoLeft=-span*aspect/2;camera.orthoRight=span*aspect/2;
    }
    fittedWidth=width;
    clampCameraTarget();engine.resize();requestDraw();
  };
  fit();
  const hemi=new HemisphericLight('diffuse-sky',new Vector3(0,1,0),scene);
  hemi.specular=Color3.Black();
  const sun=new DirectionalLight('local-time-sun',new Vector3(0,-1,0),scene);
  sun.shadowMinZ=0.1;sun.shadowMaxZ=180;
  // Shadowless cool-blue rim/fill directional light adds crisp architectural volume to shadow sides.
  const rim=new DirectionalLight('painterly-rim-fill',new Vector3(0,-1,0),scene);
  rim.shadowEnabled=false;
  rim.specular=Color3.Black();
  const shadows=new ShadowGenerator(mobile?512:2048,sun);
  shadows.usePercentageCloserFiltering=!mobile;shadows.filteringQuality=mobile?ShadowGenerator.QUALITY_LOW:ShadowGenerator.QUALITY_MEDIUM;
  shadows.bias=0.00012;shadows.normalBias=0.018;
  // Glass is an interaction treatment; the buildings keep their physical shadows.
  shadows.transparencyShadow=true;
  // Cache the static town shadow map; refresh for solar movement and transitions.
  shadows.getShadowMap()!.refreshRate=0;
  if(edgeState)configureTownEdgeShadows(shadows,scene);
  const worldStarted=performance.now();
  const world=buildWorld(scene,layout,mobile);
  canvas.dataset.worldBuildMs=String(Math.round(performance.now()-worldStarted));
  const houses=layout.plots.map(p=>buildHouse(scene,p,mobile));
  const houseMeshes=houses.flatMap(h=>h.meshes);
  const features=(layout.features??[]).map(feature=>buildFeature(scene,feature,mobile));
  const rotorMeshes=new Set(features.flatMap(model=>model.rotor?model.rotor.getChildMeshes():[]));
  const huts=(layout.hamlet?.huts??[]).map(hut=>buildFriendHut(scene,hut,mobile));
  const houseByPostId=new Map<string,(typeof houses)[number]>();
  for(const house of houses)for(const postId of house.ids)houseByPostId.set(postId,house);
  const hutByFriendId=new Map(huts.map(h=>[h.hut.id,h]));
  const baseGlassMatByMesh=new Map<import('@babylonjs/core/Meshes/mesh.js').Mesh,PBRMaterial>();
  for(const house of houses)for(const m of house.meshes){
    if(m.metadata?.glass&&!m.metadata?.companionGlowHex&&m.material){
      baseGlassMatByMesh.set(m,m.material as PBRMaterial);
    }
  }
  const createTownGlassMaterial=(name:string,base:PBRMaterial)=>{
    const mat=new PBRMaterial(name,scene);
    mat.albedoColor=base.albedoColor.clone();
    mat.metallic=0;
    mat.roughness=0.15;
    mat.clearCoat.isEnabled=true;
    mat.clearCoat.intensity=0.25;
    mat.clearCoat.roughness=0.21;
    mat.environmentIntensity=0.7;
    mat.alpha=0.86;
    new TownEdgeMaterial(mat,scene);
    new TownFocusMaterial(mat);
    return mat;
  };
  const hotGlassMatByBase=new Map<PBRMaterial,PBRMaterial>();
  const getHotGlassMat=(base:PBRMaterial)=>{
    let mat=hotGlassMatByBase.get(base);
    if(!mat){
      mat=createTownGlassMaterial(`${base.name}:hot`,base);
      hotGlassMatByBase.set(base,mat);
    }
    return mat;
  };
  let hotPlotIds=new Set<string>();
  let hotPlotSignature='';
  let postsList:readonly TownPostSummary[]=initial.posts??[];
  let postsById=new Map(postsList.map(p=>[p.id,p]));
  const hamletGazebo=layout.hamlet?buildHamletGazebo(scene,layout.hamlet.center,mobile):undefined;
  const gazeboMeshes=hamletGazebo?.meshes??[];
  const companionHouses=(layout.companions?.houses??[]).map(house=>buildCompanionHouse(scene,house,mobile));
  const seenCompanionGlowMats=new Map<PBRMaterial,string>();
  const companionGlowEntries:Array<CompanionGlowEntry & { companionId:string; baseColor:Color3 }> = companionHouses.flatMap(model=>
    model.glowMeshes.map(entry=>{
      const mat=entry.mesh.material as PBRMaterial|null;
      const key=`${model.house.id}:${entry.baseHex}:${entry.dayBase}:${entry.nightBase}`;
      if(mat){
        const owner=seenCompanionGlowMats.get(mat);
        if(owner&&owner!==key){
          const fresh=createTownGlassMaterial(`${mat.name}:${model.house.id}`,mat);
          fresh.emissiveColor=mat.emissiveColor.clone();
          fresh.emissiveIntensity=mat.emissiveIntensity;
          entry.mesh.material=fresh;
          seenCompanionGlowMats.set(fresh,key);
        }else if(!owner){
          seenCompanionGlowMats.set(mat,key);
        }
      }
      return {...entry,companionId:model.house.id,baseColor:color(entry.baseHex)};
    }),
  );
  const companionPulses=new Map<string,number>();
  const diaryDistrictBoards=(layout.diary?[...layout.diary.boards,...layout.diary.archived]:[]).map(board=>buildDiaryBoard(scene,board,mobile));
  const diarySingleBoards=(layout.diary?[layout.diary.singleBoard]:[]).map(board=>buildDiaryBoard(scene,board,mobile));
  const diaryMonths=(layout.diary?.months??[]).map(marker=>buildDiaryMonthMarker(scene,marker,mobile));
  const diaryPlaces=[
    ...diaryDistrictBoards.map(model=>({id:model.board.id,x:model.board.x,z:model.board.z,width:model.board.width,depth:model.board.depth,anchorY:model.anchorY,meshes:model.meshes,mode:'district' as const})),
    ...diarySingleBoards.map(model=>({id:model.board.id,x:model.board.x,z:model.board.z,width:model.board.width,depth:model.board.depth,anchorY:model.anchorY,meshes:model.meshes,mode:'single' as const})),
  ];
  const diaryMeshes=[...diaryDistrictBoards.flatMap(model=>model.meshes),...diarySingleBoards.flatMap(model=>model.meshes),...diaryMonths.flatMap(model=>model.meshes)];
  const places=[
    ...features.map(model=>({...model.feature,anchorY:model.anchorY,meshes:model.meshes})),
    ...huts.map(model=>({...model.hut,id:`friend:${model.hut.id}`,anchorY:model.anchorY,meshes:model.meshes})),
    ...companionHouses.map(model=>({...model.house,id:`companion:${model.house.id}`,anchorY:model.anchorY,meshes:model.meshes})),
  ];
  const placeMeshes=[...places.flatMap(place=>place.meshes),...diaryMeshes];
  if(edgeState)edgeState.field=new TownEdgeField([
    ...world.decor.map(p=>({x:p.x,z:p.z,width:p.radius*2+.8,depth:p.radius*2+.8})),
    ...layout.entities.map(p=>({...p,width:p.width+.8,depth:p.depth+.8})),
    ...houses.map(h=>({...h.plot,width:h.plot.width+.8,depth:h.plot.depth+.8})),
    ...places.map(place=>({...place,width:place.width+.8,depth:place.depth+.8})),
    ...diaryPlaces.map(place=>({...place,width:place.width+.8,depth:place.depth+.8})),
    ...(layout.hamlet?[{x:layout.hamlet.center.x,z:layout.hamlet.center.z,width:2.8,depth:2.8}]:[]),
  ]);
  const postNotices=createPostNoticeProjector(scene,camera,houses);
  const waterShader=attachTownWaterShader(scene,world.waterMeshes);
  const atmosphere=createTownAtmosphere({scene,world,houses,companions:layout.companions,seed:layout.seed,mobile});
  const roadMaterials=Array.from(new Set(world.roadMeshes.map(m=>m.material as PBRMaterial).filter(Boolean)));
  const seasons=createSeasonController({scene,world,mobile,seed:layout.seed,surfaces:[...world.snowSurfaces,...houses.flatMap(h=>h.snowSurfaces)]});
  const weather=createWeatherController(scene,layout.seed,mobile);
  seasons.set(initial.season,initial.reducedMotion);
  let seasonChanges=0;
  // Terrain plates cannot cast a useful shadow onto themselves. Excluding that
  // multi-million-instance surface cuts most shadow-map geometry while houses,
  // trees and props retain their natural shadows.
  for(const m of [...world.shadowCasters,...houseMeshes,...placeMeshes,...gazeboMeshes,...seasons.meshes.filter(m=>!m.metadata.thinInstances)])shadows.addShadowCaster(m);
  for(const m of [...world.meshes,...houseMeshes,...placeMeshes,...gazeboMeshes])if(!rotorMeshes.has(m)){m.computeWorldMatrix(true);m.freezeWorldMatrix();}
  let glow:import('@babylonjs/core/Layers/glowLayer.js').GlowLayer|undefined;
  let highlights:import('@babylonjs/core/Layers/highlightLayer.js').HighlightLayer|undefined;
  let fxaa:import('@babylonjs/core/PostProcesses/fxaaPostProcess.js').FxaaPostProcess|undefined;
  let effectsReady=false;
  const initVisualEffects=async()=>{
    if(disposed||effectsReady)return;
    const [layers,highlightModule,fxaaModule]=await Promise.all([
      import('@babylonjs/core/Layers/glowLayer.js'),
      import('@babylonjs/core/Layers/highlightLayer.js'),
      mobile?Promise.resolve(undefined):import('@babylonjs/core/PostProcesses/fxaaPostProcess.js'),
    ]);
    if(disposed)return;
    glow=new layers.GlowLayer('warm-window-scatter',scene,{mainTextureRatio:mobile?0.24:0.35});glow.intensity=0.22;
    glow.customEmissiveColorSelector=(mesh,_subMesh,material,result)=>{
      const mat=material as PBRMaterial,point=mesh.getBoundingInfo().boundingBox.centerWorld;
      const target=mesh.metadata?.townTarget as TownTarget|undefined;
      const building=target&&targetByKey.get(targetKey(target))?.building;
      const reveal=worldEdgeVisibility(scene,building?.x??point.x,0,building?.z??point.z);
      const vis=mesh.visibility??1;
      const strength=(mat.emissiveIntensity??1)*reveal*(1-(mesh.metadata?.townGlass??0))*vis;
      result.set((mat.emissiveColor?.r??0)*strength,(mat.emissiveColor?.g??0)*strength,(mat.emissiveColor?.b??0)*strength,mat.alpha);
    };
    // Empty include lists glow every emissive object. Explicit exclusions prevent
    // filter outlines from turning whole houses into night lights.
    for(const m of [...world.meshes,...gazeboMeshes,...seasons.meshes,...atmosphere.excludeFromGlow])glow.addExcludedMesh(m);
    for(const m of houseMeshes)if(!m.metadata.glass)glow.addExcludedMesh(m);
    for(const model of companionHouses)for(const m of model.meshes)if(!m.metadata?.companionGlowHex&&!m.metadata?.glass)glow.addExcludedMesh(m);
    for(const figure of figures)for(const mesh of figure.meshes)if(mesh!==figure.lanternGlow)glow.addExcludedMesh(mesh);
    highlights=new highlightModule.HighlightLayer('article-floor-highlight',scene,{mainTextureRatio:mobile?0.32:0.5});
    highlights.blurHorizontalSize=mobile?0.35:0.55;highlights.blurVerticalSize=mobile?0.35:0.55;highlights.innerGlow=false;
    if(fxaaModule){fxaa=new fxaaModule.FxaaPostProcess('brick-fxaa',1,camera);fxaa.samples=qualityMode==='high'?2:1;}
    effectsReady=true;canvas.dataset.effectsReady='true';
    lighting();
    highlightSignature='';update(state);
  };
  let ao:import('./desktop-pipeline').SSAO2RenderingPipeline|undefined;
  if(!mobile&&engine.webGLVersion===2) void (contactShadowModule??import('./desktop-pipeline')).then(module=>{
    if(disposed||!module)return;
    ao=new module.SSAO2RenderingPipeline('brick-contact-shadows',scene,{ssaoRatio:0.5,blurRatio:0.5},[camera]);
    ao.radius=0.35;ao.totalStrength=1.0;ao.samples=8;ao.expensiveBlur=false;
    canvas.dataset.contactShadows='on';requestDraw();
  }).catch(()=>{ /* Keep the base scene usable if this optional chunk fails. */ });
  const buildings:TownInteractiveBuilding[]=[
    ...houses.map(house=>({
      targets:house.ids.map(id=>({kind:'post' as const,id})), x:house.plot.x,z:house.plot.z,
      focusY:GROUND_Y+house.ids.length*FLOOR_HEIGHT*.5,
      anchorY:(target:TownTarget)=>GROUND_Y+(house.ids.indexOf(target.id)+.6)*FLOOR_HEIGHT,
      meshes:house.meshes,
    })),
    ...places.map(place=>({
      targets:[{kind:'place' as const,id:place.id}],x:place.x,z:place.z,
      focusY:GROUND_Y+place.anchorY*.5,anchorY:()=>GROUND_Y+place.anchorY,
      meshes:place.meshes,
    })),
    ...diaryPlaces.map(place=>({
      targets:[{kind:'diary' as const,id:place.id}],x:place.x,z:place.z,
      focusY:GROUND_Y+place.anchorY*.45,anchorY:()=>GROUND_Y+place.anchorY,
      meshes:place.meshes,
    })),
  ];
  const targets:TownInteractiveTarget[]=buildings.flatMap(building=>building.targets.map(target=>({target,building,meshes:[],glass:0,glassTarget:0})));
  const targetByKey=new Map(targets.map(part=>[targetKey(part.target),part]));
  function registerBuildingMeshes(){
    for(const [index,house] of houses.entries())buildings[index].meshes=[...house.meshes,...seasons.articleMeshes.filter(mesh=>house.ids.includes(mesh.metadata.postId))];
    for(const part of targets)part.meshes=[];
    for(const building of buildings)for(const mesh of building.meshes){
      const target=building.targets.find(target=>target.kind==='post'&&target.id===mesh.metadata.postId)??building.targets[0];
      const part=targetByKey.get(targetKey(target))!;
      part.meshes.push(mesh);
      mesh.metadata.townTarget=target;
      mesh.metadata.townGlass=part.glass;
      // One blended shader from the first frame avoids a pipeline swap on deselection.
      mesh.hasVertexAlpha=true;
    }
  }
  registerBuildingMeshes();
  let highlightSignature='';
  let diaryMode = initial.diaryMode ?? 'district';
  function applyDiaryMode(mode: 'district' | 'single') {
    diaryMode = mode;
    const district = mode === 'district';
    for (const model of diaryDistrictBoards) for (const mesh of model.meshes) {
      mesh.setEnabled(district); mesh.isVisible = district; mesh.isPickable = district;
    }
    for (const model of diaryMonths) for (const mesh of model.meshes) {
      mesh.setEnabled(district); mesh.isVisible = district; mesh.isPickable = false;
    }
    for (const model of diarySingleBoards) for (const mesh of model.meshes) {
      mesh.setEnabled(!district); mesh.isVisible = !district; mesh.isPickable = !district;
    }
    for (const part of targets) if (part.target.kind === 'diary') part.glassTarget = 0;
    highlightSignature = '';
  }
  applyDiaryMode(diaryMode);
  let state={...initial};let frames=0;let elapsed=0;
  let weatherMode:TownWeatherMode=initial.weatherMode??'auto';
  const resolveRainy=(mode:TownWeatherMode,slot:number)=>mode==='clear'?false:mode==='precip'?true:weatherIsPrecipitating(layout.seed,slot);
  let weatherSlot=Math.floor(Date.now()/900000),rainy=resolveRainy(weatherMode,weatherSlot);
  let lightTarget=getTownDaylight(new Date(Date.now()),state.colorMode==='night',rainy);
  let light=lightTarget,lightClock=Date.now(),lightUntil=0,lastLightAt=0;
  const shadowDirection=Vector3.Zero();
  let townNight=light.night>=.5;
  const lampColor=color('#ffc266'),windowColor=color('#ffc266');
  const dayGlass=color('#5e97a4'),nightGlass=color('#edbd6d');
  const citizens=createLife(layout,randomFor(`${layout.seed}:residents`));
  const figures=citizens.map((person,index)=>buildMinifig(scene,person.role,index,mobile,!!person.isPostman));
  type ActiveChatter={
    id:string;
    citizenIndex:number;
    text:string;
    kind:ChatterBubbleKind;
    expiresAt:number;
    postId?:string;
    postTitle?:string;
  };
  const activeBubbles=new Map<number,ActiveChatter>();
  const activeDuets=new Map<number,{partnerIndex:number;line1:string;line2:string;id1:string;id2:string}>();
  let bubbleSeq=0,pokeCursor=0,hopCursor=0,duetCursor=0,postmanCursor=0,thiefCursor=0,ambientCursor=0;
  let nextAmbientAt=3.5,lastChatterProjectAt=0,chatterDirty=false,lastChatterSignature='';
  const resolvePlotIds=(postIds?:readonly string[])=>{
    const set=new Set<string>();
    if(!postIds)return set;
    for(const postId of postIds){
      const house=houseByPostId.get(postId);
      if(house)set.add(house.plot.id);
    }
    return set;
  };
  const roofAnchorOf=(house:(typeof houses)[number])=>({
    x:house.plot.x,
    y:GROUND_Y+house.roofY+0.15,
    z:house.plot.z,
  });
  const syncHotGlassMaterials=()=>{
    for(const house of houses){
      const isHot=hotPlotIds.has(house.plot.id);
      for(const m of house.meshes){
        const base=baseGlassMatByMesh.get(m);
        if(!base)continue;
        m.material=isHot?getHotGlassMat(base):base;
      }
    }
  };
  const syncTownAtmosphereOverlays=(next:SceneState)=>{
    if(next.posts&&next.posts!==postsList){
      postsList=next.posts;
      postsById=new Map(postsList.map(p=>[p.id,p]));
    }
    const nextHotOrdered=Array.from(resolvePlotIds(next.hotPostIds)).slice(0,5);
    const nextHotSig=[...nextHotOrdered].sort().join(',');
    if(nextHotSig!==hotPlotSignature){
      hotPlotIds=new Set(nextHotOrdered);
      hotPlotSignature=nextHotSig;
      syncHotGlassMaterials();
      atmosphere.setHotPlots(hotPlotIds);
      applyLighting(performance.now());
    }
    atmosphere.setReadPlots(resolvePlotIds(next.readPostIds));

    const arcs:AtmosphereArcSpec[]=[];
    if(next.tourPostIds&&next.tourPostIds.length>=2){
      const tourHouses:(typeof houses)[number][]=[];
      for(const postId of next.tourPostIds){
        const house=houseByPostId.get(postId);
        if(!house)continue;
        if(tourHouses.length===0||tourHouses[tourHouses.length-1].plot.id!==house.plot.id){
          tourHouses.push(house);
        }
      }
      for(let i=0;i<tourHouses.length-1;i++){
        arcs.push({
          from:roofAnchorOf(tourHouses[i]),
          to:roofAnchorOf(tourHouses[i+1]),
          color:'#f5b942',
        });
      }
    }else if(next.arcSource&&next.relatedPostIds&&next.relatedPostIds.length>0){
      let fromPt:{x:number;y:number;z:number}|undefined;
      let sourcePlotId:string|undefined;
      let arcColor='#38bdf8';
      if(next.arcSource.kind==='post'){
        const srcHouse=houseByPostId.get(next.arcSource.id);
        if(srcHouse){
          fromPt=roofAnchorOf(srcHouse);
          sourcePlotId=srcHouse.plot.id;
          arcColor='#38bdf8';
        }
      }else if(next.arcSource.kind==='place'&&next.arcSource.id.startsWith('friend:')){
        const srcHut=hutByFriendId.get(next.arcSource.id.slice('friend:'.length));
        if(srcHut){
          fromPt={x:srcHut.hut.x,y:GROUND_Y+srcHut.anchorY-0.12,z:srcHut.hut.z};
          arcColor='#fbbf24';
        }
      }
      if(fromPt){
        const usedPlots=new Set<string>(sourcePlotId?[sourcePlotId]:[]);
        for(const relatedId of next.relatedPostIds){
          if(arcs.length>=4)break;
          const destHouse=houseByPostId.get(relatedId);
          if(!destHouse||usedPlots.has(destHouse.plot.id))continue;
          usedPlots.add(destHouse.plot.id);
          arcs.push({from:fromPt,to:roofAnchorOf(destHouse),color:arcColor});
        }
      }
    }
    atmosphere.setArcs(arcs);
  };
  let nightVisitorSlot=-1;
  function considerNightVisitor() {
    if(!townNight||nightVisitorSlot===weatherSlot)return;
    nightVisitorSlot=weatherSlot;
    const index=addNightVisitor(citizens,layout,rainy,randomFor(`${layout.seed}:visitor:${weatherSlot}`));
    if(index===undefined||figures[index])return;
    const figure=buildMinifig(scene,'thief',index,mobile);
    figures[index]=figure;
    if(glow)for(const mesh of figure.meshes)if(mesh!==figure.lanternGlow)glow.addExcludedMesh(mesh);
  }
  function updateCompanionGlows(night:number) {
    let maxPulse=0;
    for(const entry of companionGlowEntries){
      const pulse=companionPulses.get(entry.companionId)??0;
      if(pulse>maxPulse)maxPulse=pulse;
      const mat=entry.mesh.material as PBRMaterial|null;
      if(!mat)continue;
      mat.emissiveColor.copyFrom(entry.baseColor);
      mat.emissiveIntensity=entry.dayBase+(entry.nightBase-entry.dayBase)*night+pulse*1.45;
    }
    if(glow){
      glow.isEnabled=night>.001||maxPulse>0.01;
      glow.intensity=Math.max(light.glowIntensity,maxPulse*0.28);
    }
  }
  function pulseCompanion(id:string) {
    if(disposed)return;
    const cid=id.startsWith('companion:')?id.slice('companion:'.length):id;
    companionPulses.set(cid,1);
    if(cid==='dafeiyu')atmosphere.burstPondBubbles();
    updateCompanionGlows(light.night);
    requestDraw();
  }
  function lighting() {
    lightClock=Date.now();
    const next=getTownDaylight(new Date(lightClock),state.colorMode==='night',rainy);
    const now=performance.now();
    const changed=Math.abs(next.night-lightTarget.night)>.02||next.cloud!==lightTarget.cloud||Math.hypot(...next.direction.map((v,i)=>v-lightTarget.direction[i]))>.05;
    lightTarget=next;
    if(changed){lightUntil=frames?now+2200:0;lastLightAt=now;}
    // The page theme owns the background, independently of the town's solar day.
    scene.clearColor=Color4.FromHexString(state.colorMode==='night'?'#0b1220ff':'#ffffffff');
    applyLighting(now);
  }
  function applyLighting(now:number) {
    const amount=now>=lightUntil?1:1-Math.exp(-(now-lastLightAt)/320);
    light=blendTownDaylight(light,lightTarget,amount);lastLightAt=now;
    const {night,cloud}=light;
    sun.direction.copyFromFloats(...light.direction).normalize();
    sun.position.copyFrom(sun.direction).scaleInPlace(-70);
    sun.intensity=light.sun;
    sun.diffuse.copyFromFloats(...light.sunColor);sun.specular.copyFrom(sun.diffuse);
    hemi.diffuse.copyFromFloats(...light.skyColor);
    hemi.groundColor.copyFromFloats(...light.groundColor);
    hemi.intensity=light.sky;
    rim.direction.copyFromFloats(...light.rimDirection).normalize();
    rim.diffuse.copyFromFloats(...light.rimColor);
    rim.intensity=light.rimIntensity;
    scene.imageProcessingConfiguration.exposure=light.exposure;
    shadows.setDarkness(light.shadowDarkness);
    if(edgeState){
      edgeState.sunRay=[sun.direction.x,sun.direction.y,sun.direction.z];
      edgeState.cloudStrength=mobile?0:.36*(1-night)*(1-cloud*.75)*daylightStep(.2,1.5,sun.intensity);
    }
    if(sun.intensity>.001&&!sun.direction.equalsWithEpsilon(shadowDirection,.000001)){
      shadows.getShadowMap()?.resetRefreshCounter();shadowDirection.copyFrom(sun.direction);
    }
    const wetSheen=SEASON_PROFILES[state.season].waterVariant==='frozen'?0:cloud;
    for(const mat of roadMaterials){
      mat.clearCoat.intensity=0.25+wetSheen*0.55;
      mat.clearCoat.roughness=0.21-wetSheen*0.11;
      mat.roughness=0.29-wetSheen*0.08;
    }
    const steleWarm=color('#ffd26b');
    for(const m of [...houseMeshes,...placeMeshes])if(m.metadata.glass&&!m.metadata.companionGlowHex){
      const mat=m.material as PBRMaterial;
      if(m.metadata.steleGlowHex){
        mat.emissiveColor.copyFrom(steleWarm);
        mat.emissiveIntensity=0.25+night*1.35;
        continue;
      }
      const isHotMat=Array.from(hotGlassMatByBase.values()).includes(mat);
      mat.emissiveColor.copyFrom(windowColor);
      mat.emissiveIntensity=night*1.65*(isHotMat?1.22:1);
      Color3.LerpToRef(dayGlass,nightGlass,night,mat.albedoColor);
    }
    updateCompanionGlows(night);
    for(const m of world.lamps){const mat=m.material as PBRMaterial;mat.emissiveColor.copyFrom(lampColor);mat.emissiveIntensity=night*1.65;}
    const waterFrozen=SEASON_PROFILES[state.season].waterVariant==='frozen'||state.reducedMotion;
    waterShader.frozen=waterFrozen?1:0;
    waterShader.night=night;
    weather.set(SEASON_PROFILES[state.season].precipitation,cloud>.55,state.reducedMotion,daylightStep(.55,1,cloud));
    if(glow){
      let maxPulse=0;
      for(const value of companionPulses.values())if(value>maxPulse)maxPulse=value;
      glow.isEnabled=night>.001||maxPulse>0.01;
      glow.intensity=Math.max(light.glowIntensity,maxPulse*0.28);
    }
    const nextNight=night>=.5;
    if(nextNight!==townNight){townNight=nextNight;considerNightVisitor();}
  }
  function update(next:SceneState) {
    const seasonChanged=next.season!==state.season;
    const nextWeatherMode:TownWeatherMode=next.weatherMode??'auto';
    const nextRainy=resolveRainy(nextWeatherMode,weatherSlot);
    const weatherChanged=nextWeatherMode!==weatherMode||nextRainy!==rainy;
    weatherMode=nextWeatherMode;rainy=nextRainy;
    if(next.qualityMode&&next.qualityMode!==qualityMode)setQuality(next.qualityMode);
    const environmentChanged=next.colorMode!==state.colorMode||seasonChanged||next.reducedMotion!==state.reducedMotion||weatherChanged;
    if(seasonChanged) {
      for(const mesh of seasons.meshes){highlights?.removeMesh(mesh);glow?.removeExcludedMesh(mesh);shadows.removeShadowCaster(mesh);}
      seasons.set(next.season,next.reducedMotion);seasonChanges++;
      for(const mesh of seasons.meshes){glow?.addExcludedMesh(mesh);if(!mesh.metadata.thinInstances)shadows.addShadowCaster(mesh);}
      shadows.getShadowMap()?.resetRefreshCounter();
      registerBuildingMeshes();
    }
    if(next.diaryMode && next.diaryMode!==diaryMode){
      if(flightTarget?.kind==='diary')cancelFocus();
      applyDiaryMode(next.diaryMode);
    }
    state={...next};if(environmentChanged)lighting();
    syncTownAtmosphereOverlays(state);
    if(state.chatterEnabled===false||state.reducedMotion){
      if(activeBubbles.size>0||lastChatterSignature!==''){
        activeBubbles.clear();
        activeDuets.clear();
        chatterDirty=true;
      }
    }
    if(state.reducedMotion)seasons.tick(0,true);
    const target=flightTarget??state.target;
    const nextHighlightSignature=JSON.stringify([target,state.matchingPostIds,state.season]);
    if(nextHighlightSignature!==highlightSignature){
      const matching=state.matchingPostIds?new Set(state.matchingPostIds):undefined;
      let hasHighlight=false;
      for(const part of targets){
        const visual=targetVisualState(part.target,target,matching);
        part.glassTarget=Number(visual.glass);
        const {building}=part;
        const revealed=worldEdgeVisibility(scene,building.x,0,building.z)>.01;
        for(const mesh of part.meshes){
          if((visual.direct||visual.matches)&&revealed){highlights?.addMesh(mesh,color(visual.direct?'#90e3d4':'#edbb53'));hasHighlight=true;}
          else highlights?.removeMesh(mesh);
        }
      }
      if(highlights)highlights.isEnabled=hasHighlight;
      highlightSignature=nextHighlightSignature;
    }
    const anchorNow=flightTarget??state.target;
    if(anchorNow)anchorTarget(anchorNow);
    requestDraw();
  }
  function getTargetAnchor(target:TownTarget){
    const building=targetByKey.get(targetKey(target))?.building;if(!building)return;
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
    scene.updateTransformMatrix();
    const point=new Vector3(building.x,building.anchorY(target),building.z);
    const p=Vector3.Project(point,Matrix.Identity(),scene.getTransformMatrix(),camera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight()));
    return {x:rect.left+p.x*rect.width/engine.getRenderWidth(),y:rect.top+p.y*rect.height/engine.getRenderHeight()};
  }
  function anchorTarget(target:TownTarget){
    const a=getTargetAnchor(target);if(!a)return;
    callbacks().onResolveTargetAnchor(target,a);return a;
  }
  const clearHover=()=>{lastHover=undefined;callbacks().onHoverTarget(undefined);};
  let lastHover:string|undefined,lastPickAt=0;
  const pointers=new Map<number,{x:number;y:number;type:string}>();
  let pinch:{startDistance:number;startZoom:number;moved:boolean}|undefined;
  const distanceBetween=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
  const applyZoom=(nextZoom:number)=>{
    const clamped=clampZoom(nextZoom);if(Math.abs(clamped-zoom)<0.0001)return;
    const scale=zoom/clamped;
    const centerX=(camera.orthoLeft!+camera.orthoRight!)/2,centerY=(camera.orthoTop!+camera.orthoBottom!)/2;
    // Zoom the current framing, including any bottom crop from browser chrome.
    camera.orthoLeft=centerX+(camera.orthoLeft!-centerX)*scale;
    camera.orthoRight=centerX+(camera.orthoRight!-centerX)*scale;
    camera.orthoTop=centerY+(camera.orthoTop!-centerY)*scale;
    camera.orthoBottom=centerY+(camera.orthoBottom!-centerY)*scale;
    zoom=clamped;clampCameraTarget();requestDraw();
  };
  let flightTarget:TownTarget|undefined;
  let focusFlight: { from: TownCameraPose; to: Vector3; started:number; maxZoom:number; onComplete:()=>void; onCancel?:()=>void } | undefined;
  let cameraGlide: { from: TownCameraPose; to: TownCameraPose; started: number; duration: number } | undefined;
  const easeQuint=(t:number)=>t*t*t*(10+t*(-15+6*t));
  const cancelGlide=()=>{cameraGlide=undefined;};
  const clearSettledFlightTarget=()=>{
    if(flightTarget&&!focusFlight){
      delete canvas.dataset.focusPost;delete canvas.dataset.focusProgress;
      flightTarget=undefined;
      update(state);
    }
  };
  function cancelFocus(){
    cancelGlide();
    const cancel=focusFlight?.onCancel;
    if(focusFlight){delete canvas.dataset.focusPost;delete canvas.dataset.focusProgress;}
    const held=flightTarget;focusFlight=undefined;flightTarget=undefined;
    if(held)update(state);
    cancel?.();
  }
  function focusTarget(target:TownTarget,onComplete:()=>void,onCancel?:()=>void,maxZoom=ARTICLE_FOCUS_ZOOM){
    const building=targetByKey.get(targetKey(target))?.building;if(!building)return false;
    if(disposed||paused||!inView||!visible||!firstFramePublished||state.reducedMotion)return false;
    cancelFocus();
    flightTarget=target;
    focusFlight={from:getCameraPose(),to:new Vector3(building.x,building.focusY,building.z),started:performance.now(),maxZoom,onComplete,onCancel};
    canvas.dataset.focusPost=target.id;canvas.dataset.focusProgress='0';
    canvas.dataset.focusDurationMs=String(ARTICLE_FOCUS_MS);
    clearHover();update(state);
    return true;
  }
  function focusPost(id:string,onComplete:()=>void){return focusTarget({kind:'post',id},onComplete);}
  function focusPlace(id:string,onComplete:()=>void,onCancel?:()=>void,maxZoom?:number){
    const resolvedZoom=maxZoom??(id.startsWith('companion:')||id==='chronicle'?2.05:ARTICLE_FOCUS_ZOOM);
    return focusTarget({kind:'place',id},onComplete,onCancel,resolvedZoom);
  }
  function focusDiary(id:string,onComplete:()=>void,onCancel?:()=>void){return focusTarget({kind:'diary',id},onComplete,onCancel,1.55);}
  function pick(event:PointerEvent){
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    // Pick ALL real solid surfaces. Roof/terrain/tree occlusion is respected;
    // a hidden wall can never be clicked through another object.
    const pickable=(m:import('@babylonjs/core/Meshes/abstractMesh.js').AbstractMesh)=>{
      if(!m.isPickable||!m.isVisible)return false;
      if(m.metadata?.citizen!==undefined)return !state.reducedMotion&&m.visibility>.55;
      const target=m.metadata?.townTarget as TownTarget|undefined;
      const building=target&&targetByKey.get(targetKey(target))?.building;
      return !building||worldEdgeVisibility(scene,building.x,0,building.z)>.2;
    };
    const revealed=(hit:PickingInfo)=>{
      const mesh=hit.pickedMesh;
      if(!mesh)return true;
      const index=mesh.getIndices()?.[hit.faceId*3],anchors=mesh.getVerticesData('edgeAnchor');
      if(index===undefined||!anchors)return true;
      const point=Vector3.TransformCoordinates(new Vector3(anchors[index*2],0,anchors[index*2+1]),mesh.getWorldMatrix());
      return worldEdgeVisibility(scene,point.x,0,point.z)>.2;
    };
    let hit:PickingInfo|null=scene.pick(x,y,pickable);
    // An invisible tree must not occlude a visible article behind its footprint.
    if(hit?.hit&&!revealed(hit))hit=scene.multiPick(x,y,pickable)?.sort((a,b)=>a.distance-b.distance).find(revealed)??null;
    const data=hit?.hit?hit.pickedMesh?.metadata:undefined;
    return data?.citizen!==undefined?{citizen:Number(data.citizen)}:data?.townTarget as TownTarget|undefined;
  }
  const onWheel=(e:WheelEvent)=>{e.preventDefault();cancelGlide();if(focusFlight){if(!focusFlight.onCancel)return;cancelFocus();}clearSettledFlightTarget();applyZoom(zoom-e.deltaY*0.0015);clearHover();};
  const onMove=(e:PointerEvent)=>{
    if(focusFlight)return;
    if(pointers.has(e.pointerId))pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,type:e.pointerType});
    if(pinch&&pointers.size>=2){
      const [a,b]=Array.from(pointers.values());
      const ratio=distanceBetween(a,b)/Math.max(1,pinch.startDistance);
      if(Math.abs(ratio-1)>0.01)pinch.moved=true;
      applyZoom(pinch.startZoom*ratio);
      clearHover();
      canvas.style.cursor='grabbing';
      return;
    }
    if(down&&e.pointerId===down.pointerId&&e.buttons===1){
      const dx=e.clientX-down.lastX,dy=e.clientY-down.lastY;
      down.lastX=e.clientX;down.lastY=e.clientY;
      const totalX=e.clientX-down.x,totalY=e.clientY-down.y;
      if(down.moved||Math.hypot(totalX,totalY)>7){
        if(!down.moved){clearHover();}
        down.moved=true;
        const perPixel=(camera.orthoRight!-camera.orthoLeft!)/canvas.clientWidth;
        const pan=getDragPanDelta(camera.alpha,camera.beta,dx,dy,perPixel);
        camera.target.x+=pan.x;camera.target.z+=pan.z;
        clampCameraTarget();requestDraw();canvas.style.cursor='grabbing';
        return;
      }
    }
    // Touch has no hover: previews are selected explicitly on pointer-up.
    if(e.pointerType!=='mouse')return;
    const now=performance.now();if(now-lastPickAt<32)return;lastPickAt=now;
    const hit=pick(e),target=hit&&'kind' in hit?hit:undefined;canvas.style.cursor=hit?'pointer':'grab';
    const key=target?targetKey(target):undefined;
    if(key!==lastHover){lastHover=key;callbacks().onHoverTarget(target,target?{x:e.clientX,y:e.clientY}:undefined);}
  };
  const onLeave=(e:PointerEvent)=>{if(e.pointerType!=='mouse')return;clearHover();if(!down)canvas.style.cursor='grab';};
  let down:{x:number;y:number;lastX:number;lastY:number;pointerId:number;moved:boolean}|undefined;
  const onDown=(e:PointerEvent)=>{
    cancelGlide();
    if(focusFlight){if(!focusFlight.onCancel)return;cancelFocus();}
    clearSettledFlightTarget();
    if(e.button!==0||(e.pointerType==='mouse'&&!e.isPrimary))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,type:e.pointerType});
    canvas.setPointerCapture?.(e.pointerId);
    if(e.pointerType==='touch'&&pointers.size===2){
      const [a,b]=Array.from(pointers.values());
      pinch={startDistance:distanceBetween(a,b),startZoom:zoom,moved:false};
      if(down){down.moved=true;down=undefined;}
      clearHover();canvas.style.cursor='grabbing';
      return;
    }
    if(down||pointers.size!==1)return;
    down={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,pointerId:e.pointerId,moved:false};
  };
  const releasePointer=(pointerId:number)=>{if(canvas.hasPointerCapture?.(pointerId))canvas.releasePointerCapture(pointerId);pointers.delete(pointerId);};
  const finishPointer=(e:PointerEvent,select:boolean)=>{
    if(pinch){
      releasePointer(e.pointerId);
      if(pointers.size<2)pinch=undefined;
      canvas.style.cursor='grab';
      return;
    }
    if(!down||e.pointerId!==down.pointerId){releasePointer(e.pointerId);return;}
    if(select&&!down.moved&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<7){
      const hit=pick(e);
      if(hit&&'kind' in hit)callbacks().onSelectTarget(hit,e.pointerType);
      else if(hit&&'citizen' in hit){
        const citizenIndex=hit.citizen;
        const person=citizens[citizenIndex];
        if(person){
          const res=pokeCitizen(person,camera.position,elapsed);
          if(state.chatterEnabled!==false&&!state.reducedMotion){
            const text=res.hopped
              ? HOP_LINES[(hopCursor++)%HOP_LINES.length]
              : POKE_LINES[(pokeCursor++)%POKE_LINES.length];
            activeBubbles.set(citizenIndex,{
              id:`poke:${++bubbleSeq}`,
              citizenIndex,
              text,
              kind:res.hopped?'hop':'poke',
              expiresAt:elapsed+3.6,
            });
            chatterDirty=true;
          }
          requestDraw();
        }
        clearHover();
      }
      else{clearHover();callbacks().onSelectEmpty?.();}
    }
    releasePointer(down.pointerId);
    down=undefined;canvas.style.cursor='grab';
  };
  const onUp=(e:PointerEvent)=>finishPointer(e,true);
  const onCancel=(e:PointerEvent)=>finishPointer(e,false);
  canvas.addEventListener('wheel',onWheel,{passive:false});canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerleave',onLeave);canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onCancel);
  considerNightVisitor();lighting();update(initial);
  scene.blockMaterialDirtyMechanism=false;
  canvas.dataset.sceneBuildMs=String(Math.round(performance.now()-buildStarted));
  const resize=new ResizeObserver(()=>{if(paused)return;fit(true);if(state.target)anchorTarget(state.target);});resize.observe(canvas.parentElement!);
  let lastDiagnostics=0,slowRenderFrames=0,firstFramePublished=false,lastRotorShadow=0;
  let edgeHighlightSignature='';
  const viewTransform=Matrix.Zero();
  let edgeZoom=zoom,edgeInitialized=false,edgeWasReduced=state.reducedMotion;
  let restoreEdge: ((transform: Matrix) => boolean) | undefined;
  function captureReturnView(pose:TownCameraPose){
    const projection=edgeState&&viewTransform.clone(), restoreFootprint=edgeState?.field.saveFootprint();
    return ()=>{
      cancelGlide();
      applyZoom(pose.zoom);
      camera.target.set(pose.x,pose.y,pose.z);
      clampCameraTarget();
      delete canvas.dataset.focusPost;delete canvas.dataset.focusProgress;
      flightTarget=undefined;update(state);
      if(projection&&restoreFootprint)restoreEdge=(transform)=>{
        if(!transform.m.every((value,i)=>Math.abs(value-projection.m[i])<1e-6))return false;
        restoreFootprint();return true;
      };
      requestDraw();
    };
  }
  function publishDiagnostics(now:number){
    canvas.dataset.ready='true';canvas.dataset.frames=String(frames);canvas.dataset.weather=rainy?weather.kind:'clear';canvas.dataset.season=state.season;canvas.dataset.colorMode=state.colorMode;canvas.dataset.reducedMotion=String(state.reducedMotion);canvas.dataset.seasonChanges=String(seasonChanges);canvas.dataset.seasonCover=String(seasons.coverCount);canvas.dataset.seasonTransition=String(seasons.transitioning);canvas.dataset.precipitationAnimated=String(weather.animated);canvas.dataset.renderer=engine.webGLVersion===2?'webgl2':'webgl1';
    canvas.dataset.cameraX=camera.target.x.toFixed(2);canvas.dataset.cameraY=camera.target.y.toFixed(2);canvas.dataset.cameraZ=camera.target.z.toFixed(2);canvas.dataset.zoom=zoom.toFixed(3);canvas.dataset.rainDrops=String(weather.count);
    canvas.dataset.sceneMeshes=String(scene.meshes.length);canvas.dataset.sceneMaterials=String(scene.materials.length);canvas.dataset.sceneVertices=String(scene.getTotalVertices());canvas.dataset.thinInstances=String(scene.meshes.reduce((sum,mesh)=>sum+('thinInstanceCount' in mesh?Number(mesh.thinInstanceCount):0),0));lastDiagnostics=now;
    canvas.dataset.edgeReveal=edgeState?edgeCloseAmount(zoom,defaultZoom).toFixed(3):'0.000';
    canvas.dataset.edgeAnimating=String(edgeState?.field.animating??false);
    canvas.dataset.focusTarget=(flightTarget??state.target)?targetKey((flightTarget??state.target)!):'';
    canvas.dataset.glassBuildings=String(buildings.filter(building=>building.targets.every(target=>targetByKey.get(targetKey(target))!.glass>.95)).length);
    canvas.dataset.solidBuildings=String(buildings.filter(building=>building.targets.some(target=>targetByKey.get(targetKey(target))!.glass<.01)).length);
    canvas.dataset.glassTargets=targets.filter(part=>part.glass>.95).map(part=>targetKey(part.target)).join(',');
    canvas.dataset.solidTargets=targets.filter(part=>part.glass<.01).map(part=>targetKey(part.target)).join(',');
    canvas.dataset.matchingPosts=state.matchingPostIds?.join(',')??'';
    canvas.dataset.solarHour=light.hour.toFixed(3);canvas.dataset.townNight=String(townNight);
    canvas.dataset.sunDirection=sun.direction.asArray().map(v=>v.toFixed(4)).join(',');canvas.dataset.sunIntensity=sun.intensity.toFixed(4);
    canvas.dataset.skyIntensity=hemi.intensity.toFixed(4);canvas.dataset.windowLight=light.night.toFixed(4);
    canvas.dataset.cloud=light.cloud.toFixed(4);canvas.dataset.lightTransition=String(now<lightUntil);
    canvas.dataset.lightCount=String(scene.lights.length);canvas.dataset.canvasBackground=scene.clearColor.toHexString();
    canvas.dataset.studioReflections=String(!!scene.environmentTexture);canvas.dataset.cloudShadows=mobile?'off':'on';
    canvas.dataset.cloudShadowStrength=(edgeState?.cloudStrength??0).toFixed(3);
  }
  function render(){
    if(disposed||paused||!inView||!visible)return;
    const now=performance.now();if(now-lastFrame<((focusFlight||cameraGlide)?1000/60:mobile?1000/24:1000/30))return;
    const frameSeconds=lastFrame?(now-lastFrame)/1000:0.016;
    const dt=Math.min(0.05,frameSeconds);lastFrame=now;elapsed+=dt;
    let completedFocus:(()=>void)|undefined;
    if(focusFlight){
      const age=now-focusFlight.started;
      const pose=getArticleFocusPose(focusFlight.from,focusFlight.to,age,focusFlight.maxZoom);
      applyZoom(pose.zoom);
      camera.target.set(pose.x,pose.y,pose.z);
      canvas.dataset.focusProgress=String(Math.min(1,age/ARTICLE_FOCUS_MS));
      if(age>=ARTICLE_FOCUS_MS){
        completedFocus=focusFlight.onComplete;
        focusFlight=undefined;
        const settledTarget=flightTarget;
        if(settledTarget?.kind==='diary'||(settledTarget?.kind==='place'&&(settledTarget.id.startsWith('companion:')||settledTarget.id==='chronicle'))){
          anchorTarget(settledTarget);
          delete canvas.dataset.focusPost;delete canvas.dataset.focusProgress;
          flightTarget=undefined;
          update(state);
        }
      }
    }else if(cameraGlide){
      const age=now-cameraGlide.started;
      const t=Math.max(0,Math.min(1,age/cameraGlide.duration));
      const e=easeQuint(t);
      const startSpan=1/cameraGlide.from.zoom,endSpan=1/cameraGlide.to.zoom;
      applyZoom(1/(startSpan+(endSpan-startSpan)*e));
      camera.target.set(
        cameraGlide.from.x+(cameraGlide.to.x-cameraGlide.from.x)*e,
        cameraGlide.from.y+(cameraGlide.to.y-cameraGlide.from.y)*e,
        cameraGlide.from.z+(cameraGlide.to.z-cameraGlide.from.z)*e,
      );
      clampCameraTarget();
      if(t>=1)cameraGlide=undefined;
    }
    scene.updateTransformMatrix();
    const transform=scene.getTransformMatrix();
    const viewChanged=!transform.equals(viewTransform);
    let edgeMoved=false;
    if(edgeState){
      edgeState.lift=state.reducedMotion?0:1;
      edgeState.cloudTime=state.reducedMotion?0:elapsed;
      const edgeRevision=edgeState.field.revision;
      // Advance existing motion before assigning new targets, so the elapsed
      // time before a zoom cannot consume its entire retreat on the first frame.
      edgeMoved=!restoreEdge&&edgeState.field.tick(dt,state.reducedMotion);
      if(restoreEdge||!edgeInitialized||edgeZoom!==zoom||viewChanged){
        if(!restoreEdge?.(transform)){
          // If the projection changed while away, fit its new footprint before drawing.
          const initial=!edgeInitialized||!!restoreEdge;
          const portrait=mobile&&canvas.clientHeight>canvas.clientWidth?Math.max(0,Math.min(1,(zoom/defaultZoom-.75)/.25)):0;
          edgeState.field.retarget(transform.m,mobile?.065-.03*portrait:0,zoom!==edgeZoom,state.reducedMotion||initial,initial,!initial&&zoom>edgeZoom,[1-.08*portrait,1+.12*portrait]);
        }
        restoreEdge=undefined;
        edgeZoom=zoom;edgeInitialized=true;
        edgeMoved=edgeState.field.tick(0,state.reducedMotion)||edgeMoved;
      }
      if(edgeRevision!==edgeState.field.revision){
        edgeMoved=true;edgeState.texture.update(edgeState.field.data);shadows.getShadowMap()?.resetRefreshCounter();
      }
      if(edgeWasReduced!==state.reducedMotion){edgeWasReduced=state.reducedMotion;shadows.getShadowMap()?.resetRefreshCounter();}
      const edgeHighlights=buildings.map(building=>Number(worldEdgeVisibility(scene,building.x,0,building.z)>.01)).join('');
      if(edgeHighlights!==edgeHighlightSignature){edgeHighlightSignature=edgeHighlights;highlightSignature='';if(effectsReady)update(state);}
    }
    if(viewChanged)viewTransform.copyFrom(transform);
    const slot=Math.floor(Date.now()/900000);
    if(slot!==weatherSlot){weatherSlot=slot;rainy=resolveRainy(weatherMode,slot);lighting();considerNightVisitor();}
    if(Math.abs(Date.now()-lightClock)>=1000)lighting();
    else if(light!==lightTarget&&(now-lastLightAt>=100||now>=lightUntil))applyLighting(now);
    if(!state.reducedMotion){
      tickLife(citizens,dt,layout,{night:townNight,rainy,hotPlotIds});
      for(const model of features)if(model.rotor)model.rotor.rotation.z=(model.rotor.rotation.z+dt*Math.PI/22.5)%(Math.PI*2);
      // Refresh moving sail shadows four times a second, retaining the town cache.
      if(features.some(m=>m.rotor)&&now-lastRotorShadow>=250){shadows.getShadowMap()?.resetRefreshCounter();lastRotorShadow=now;}
    }
    citizens.forEach((p,i)=>{
      const f=figures[i];f.root.position.set(p.position.x,GROUND_Y,p.position.z);
      // Raised bridge follows its real deck, with short ramps at both ends.
      if(world.bridge){const b=world.bridge,dx=p.position.x-b.x,dz=p.position.z-b.z,c=Math.cos(b.rotationY),s=Math.sin(b.rotationY),along=dx*c-dz*s,across=dx*s+dz*c;if(Math.abs(across)<0.85&&Math.abs(along)<2.2)f.root.position.y=0.10+0.12*Math.min(1,(2.2-Math.abs(along))/0.3);}
      poseMinifig(f,p,dt,elapsed,state.reducedMotion,townNight,rainy&&state.season!=='winter');
      const edge=Math.min(p.position.x-BOARD.minX,BOARD.maxX-p.position.x,p.position.z-BOARD.minZ,BOARD.maxZ-p.position.z);
      const revealed=worldEdgeVisibility(scene,p.position.x,0,p.position.z);
      const opacity=p.opacity*Math.max(0,Math.min(1,edge/0.5))*revealed;
      f.root.setEnabled(opacity>.001);
      for(const m of f.meshes)m.visibility=opacity;
    });
    weather.tick(dt);seasons.tick(dt,state.reducedMotion);
    const waterFrozen=SEASON_PROFILES[state.season].waterVariant==='frozen'||state.reducedMotion;
    waterShader.frozen=waterFrozen?1:0;
    waterShader.night=light.night;
    waterShader.time=waterFrozen?0:elapsed;
    let guardPos:{x:number;z:number}|null=null;
    if(townNight){
      const guardIndex=citizens.findIndex(p=>p.role==='guard'&&p.opacity>0.05&&p.state!=='inside'&&p.state!=='gone');
      if(guardIndex>=0&&figures[guardIndex]?.lantern?.isEnabled())guardPos=citizens[guardIndex].position;
    }
    let pulseAnimating=false;
    if(companionPulses.size>0){
      for(const [cid,val] of companionPulses){
        const nextVal=state.reducedMotion?0:Math.max(0,val-dt/1.4);
        if(nextVal>0.001){companionPulses.set(cid,nextVal);pulseAnimating=true;}
        else companionPulses.delete(cid);
      }
      updateCompanionGlows(light.night);
    }
    atmosphere.tick(dt,elapsed,{season:state.season,night:light.night,reducedMotion:state.reducedMotion,guardPos});
    let glassAnimating=false;
    for(const part of targets){
      part.glass=stepGlass(part.glass,part.glassTarget,dt,state.reducedMotion);
      glassAnimating ||= part.glass!==part.glassTarget;
      for(const mesh of part.meshes){
        mesh.metadata.townGlass=part.glass;
        if(mesh.metadata.seasonal)mesh.visibility=seasons.opacity;
      }
    }
    if(state.season!=='winter')for(const m of world.glints)m.visibility=daylightStep(.05,.8,sun.intensity)*(state.reducedMotion?.65:.65+Math.sin(elapsed*1.5)*.15);
    if(state.target&&viewChanged)anchorTarget(state.target);
    const renderStarted=performance.now();scene.render();const renderCost=performance.now()-renderStarted;frames++;
    const noticeFrame=postNotices.project(state.newPostIds, state.guidePostId, canvas.clientWidth, canvas.clientHeight);
    if(noticeFrame)callbacks().onResolveNewPostAnchors?.(noticeFrame);
    // Citizen chatter bubble scheduling & throttled 3D->2D projection.
    const chatterOn=state.chatterEnabled!==false&&!state.reducedMotion;
    for(const [idx,item] of activeBubbles){
      const p=citizens[idx];
      const visibleCitizen=!!p&&p.opacity>0.15&&p.state!=='inside'&&p.state!=='resident'&&p.state!=='gone';
      if(!visibleCitizen||elapsed>=item.expiresAt){
        activeBubbles.delete(idx);
        chatterDirty=true;
      }
    }
    if(chatterOn){
      // 1. Guard chase & thief escape alert bubbles.
      citizens.forEach((p,idx)=>{
        if(p.role==='guard'&&p.chasing){
          const cur=activeBubbles.get(idx);
          if(!cur||cur.kind!=='alert'){
            activeBubbles.set(idx,{id:`alert:${++bubbleSeq}`,citizenIndex:idx,text:GUARD_CHASE_LINE,kind:'alert',expiresAt:elapsed+0.7});
            chatterDirty=true;
          }else{
            cur.expiresAt=elapsed+0.5;
          }
        }else if(p.role==='thief'&&p.state==='escaping'&&p.opacity>0.35){
          const cur=activeBubbles.get(idx);
          if(!cur||cur.kind!=='alert'){
            activeBubbles.set(idx,{id:`alert:${++bubbleSeq}`,citizenIndex:idx,text:THIEF_ESCAPE_LINES[(thiefCursor++)%THIEF_ESCAPE_LINES.length],kind:'alert',expiresAt:elapsed+3.2});
            chatterDirty=true;
          }
        }
      });

      // 2. Two-person mini-theater duet when citizens pause to chat.
      if(!focusFlight){
        const liveSpeakerIds=new Set<number>();
        citizens.forEach((p,idx)=>{
          if(p.conversationLeft>0&&!p.chattingSecond&&p.companion){
            const partnerIndex=citizens.indexOf(p.companion);
            if(partnerIndex<0)return;
            liveSpeakerIds.add(idx);
            let duet=activeDuets.get(idx);
            if(!duet){
              const pair=CHAT_DUETS[(duetCursor++)%CHAT_DUETS.length];
              duet={partnerIndex,line1:pair[0],line2:pair[1],id1:`duet:${++bubbleSeq}`,id2:`duet:${++bubbleSeq}`};
              activeDuets.set(idx,duet);
            }
            const firstHalf=p.conversationLeft>=2.2;
            const speakerIdx=firstHalf?idx:duet.partnerIndex;
            const otherIdx=firstHalf?duet.partnerIndex:idx;
            const speakerId=firstHalf?duet.id1:duet.id2;
            const speakerText=firstHalf?duet.line1:duet.line2;
            const otherCur=activeBubbles.get(otherIdx);
            if(otherCur?.kind==='duet'){activeBubbles.delete(otherIdx);chatterDirty=true;}
            const cur=activeBubbles.get(speakerIdx);
            if(!cur||(cur.kind!=='poke'&&cur.kind!=='hop'&&cur.id!==speakerId)){
              activeBubbles.set(speakerIdx,{
                id:speakerId,
                citizenIndex:speakerIdx,
                text:speakerText,
                kind:'duet',
                expiresAt:elapsed+2.5,
              });
              chatterDirty=true;
            }
          }
        });
        for(const [speakerIdx,duet] of activeDuets){
          if(!liveSpeakerIds.has(speakerIdx)){
            if(activeBubbles.get(speakerIdx)?.kind==='duet'){activeBubbles.delete(speakerIdx);chatterDirty=true;}
            if(activeBubbles.get(duet.partnerIndex)?.kind==='duet'){activeBubbles.delete(duet.partnerIndex);chatterDirty=true;}
            activeDuets.delete(speakerIdx);
          }
        }
      }

      // 3. Calm ambient chatter every ~9s (capped at max 2 ambient/duet/postman bubbles).
      if(!focusFlight&&elapsed>=nextAmbientAt){
        nextAmbientAt=elapsed+8.6+(bubbleSeq%3)*0.6;
        let ambientCount=0;
        for(const item of activeBubbles.values()){
          if(item.kind==='ambient'||item.kind==='duet'||item.kind==='postman')ambientCount++;
        }
        if(ambientCount<2&&canvas.clientWidth>0&&canvas.clientHeight>0){
          const vp=camera.viewport.toGlobal(canvas.clientWidth,canvas.clientHeight);
          const xform=scene.getTransformMatrix();
          const eligible:number[]=[];
          citizens.forEach((p,idx)=>{
            if(activeBubbles.has(idx))return;
            if(p.role==='thief'||p.chasing||p.state!=='walking'||p.opacity<0.65)return;
            if(worldEdgeVisibility(scene,p.position.x,0,p.position.z)<0.75)return;
            const proj=Vector3.Project(new Vector3(p.position.x,GROUND_Y+1.18,p.position.z),Matrix.IdentityReadOnly,xform,vp);
            if(proj.z>=0&&proj.z<=1&&proj.x>=64&&proj.x<=canvas.clientWidth-64&&proj.y>=56&&proj.y<=canvas.clientHeight-56){
              eligible.push(idx);
            }
          });
          if(eligible.length>0){
            const chosenIdx=eligible[(ambientCursor++)%eligible.length];
            const person=citizens[chosenIdx];
            if(person.isPostman){
              activeBubbles.set(chosenIdx,{
                id:`postman:${++bubbleSeq}`,
                citizenIndex:chosenIdx,
                text:POSTMAN_LINES[(postmanCursor++)%POSTMAN_LINES.length],
                kind:'postman',
                expiresAt:elapsed+5.5,
              });
              chatterDirty=true;
            }else{
              // Prefer linking to the nearest house so clicking the bubble opens its real post!
              let nearestHouse:(typeof houses)[number]|undefined;
              let nearestDist=6.2;
              for(const house of houses){
                const d=Math.hypot(house.plot.x-person.position.x,house.plot.z-person.position.z);
                if(d<nearestDist){nearestDist=d;nearestHouse=house;}
              }
              let chosenPost:TownPostSummary|undefined;
              if(nearestHouse&&nearestHouse.ids.length>0){
                const pid=nearestHouse.ids[(ambientCursor+chosenIdx)%nearestHouse.ids.length];
                chosenPost=postsById.get(pid);
              }
              if(!chosenPost&&postsList.length>0){
                chosenPost=postsList[(ambientCursor+chosenIdx)%postsList.length];
              }
              if(chosenPost){
                activeBubbles.set(chosenIdx,{
                  id:`ambient:${++bubbleSeq}`,
                  citizenIndex:chosenIdx,
                  text:chatterForPost(chosenPost),
                  kind:'ambient',
                  expiresAt:elapsed+5.5,
                  postId:chosenPost.id,
                  postTitle:chosenPost.title,
                });
                chatterDirty=true;
              }
            }
          }
        }
      }
    }
    if(chatterDirty||viewChanged||(chatterOn&&activeBubbles.size>0&&now-lastChatterProjectAt>=80)){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const projected:ChatterBubbleItem[]=[];
      if(chatterOn&&w>0&&h>0&&activeBubbles.size>0){
        const vp=camera.viewport.toGlobal(w,h);
        const xform=scene.getTransformMatrix();
        for(const item of activeBubbles.values()){
          const p=citizens[item.citizenIndex];
          if(!p||p.opacity<=0.15)continue;
          if(worldEdgeVisibility(scene,p.position.x,0,p.position.z)<0.3)continue;
          const pt=Vector3.Project(new Vector3(p.position.x,GROUND_Y+1.18,p.position.z),Matrix.IdentityReadOnly,xform,vp);
          if(pt.z>=0&&pt.z<=1&&pt.x>=24&&pt.x<=w-24&&pt.y>=28&&pt.y<=h-24){
            projected.push({
              id:item.id,
              citizenIndex:item.citizenIndex,
              text:item.text,
              kind:item.kind,
              x:Math.round(pt.x*10)/10,
              y:Math.round(pt.y*10)/10,
              ...(item.postId?{postId:item.postId,postTitle:item.postTitle}:{}),
            });
          }
        }
      }
      chatterDirty=false;
      lastChatterProjectAt=now;
      const nextChatterSignature=projected.map(item=>`${item.id}:${item.text}:${Math.round(item.x)}:${Math.round(item.y)}`).join('|');
      if(nextChatterSignature!==lastChatterSignature){
        lastChatterSignature=nextChatterSignature;
        callbacks().onChatterFrame?.(projected);
      }
    }
    if(!firstFramePublished&&scene.isReady()){
      // A render call can finish while shader/texture imports are still pending.
      // Keep the loader until the base town can actually be drawn.
      firstFramePublished=true;
      onFirstFrame?.();
      // Present the complete base scene before attaching secondary pipelines.
      window.setTimeout(()=>{void initVisualEffects();},mobile?350:0);
    }
    if(ao&&renderCost>55){slowRenderFrames++;if(slowRenderFrames>=4){ao.dispose();ao=undefined;canvas.dataset.adaptiveAo='off';}}else slowRenderFrames=Math.max(0,slowRenderFrames-1);
    if(frames===1||focusFlight||cameraGlide||completedFocus||viewChanged||edgeMoved||now-lastDiagnostics>500)publishDiagnostics(now);
    completedFocus?.();
    if(state.reducedMotion&&!cameraGlide&&!glassAnimating&&!pulseAnimating&&--renderBurst<=0&&now>=lightUntil&&firstFramePublished&&effectsReady&&scene.isReady()&&engine.areAllEffectsReady()){
      engine.stopRenderLoop(render);canvas.dataset.renderLoop='idle';publishDiagnostics(now);
      // A static town sleeps between minute boundaries; weather slots align too.
      weatherWakeTimer=window.setTimeout(requestDraw,60000-Date.now()%60000+1);
    }
  }
  function setCameraPose(pose?:TownCameraPose){
    if(disposed)return;
    cancelFocus();
    zoom=clampZoom(pose?.zoom??defaultZoom);
    camera.target.set(pose?.x??0,pose?.y??0.2,pose?.z??0);
    delete canvas.dataset.focusPost;delete canvas.dataset.focusProgress;
    flightTarget=undefined;
    if(canvas.clientWidth>0&&canvas.clientHeight>0)fit(true);
    else clampCameraTarget();
    update(state);
    requestDraw();
  }
  function setPaused(nextPaused:boolean){
    if(disposed||paused===nextPaused)return;
    paused=nextPaused;
    if(paused){
      engine.stopRenderLoop();
      window.clearTimeout(weatherWakeTimer);weatherWakeTimer=undefined;
      canvas.dataset.renderLoop='paused';
      return;
    }
    lastFrame=0;
    if(canvas.clientWidth>0&&canvas.clientHeight>0)fit(true);
    requestDraw();
  }
  function zoomBy(delta:number){
    if(disposed)return;
    cancelGlide();
    if(focusFlight){if(!focusFlight.onCancel)return;cancelFocus();}
    clearSettledFlightTarget();
    applyZoom(zoom+delta);
    clearHover();
  }
  function panToPoint(x:number,z:number,targetZoom?:number){
    if(disposed)return;
    cancelGlide();
    if(focusFlight){if(!focusFlight.onCancel)return;cancelFocus();}
    clearSettledFlightTarget();
    clearHover();
    const nextZoom=clampZoom(targetZoom??zoom);
    const panBounds=getCameraPanBounds(
      townTerrainBounds,camera.alpha,camera.beta,
      camera.orthoRight!-camera.orthoLeft!,camera.orthoTop!-camera.orthoBottom!,
    );
    const clamped=clampToTownTerrain(clampToPanBounds({x,z},panBounds));
    if(state.reducedMotion||paused||!inView||!visible||!firstFramePublished){
      applyZoom(nextZoom);
      camera.target.set(clamped.x,0.2,clamped.z);
      clampCameraTarget();
      scene.updateTransformMatrix();
      requestDraw();
      return;
    }
    cameraGlide={
      from:getCameraPose(),
      to:{x:clamped.x,y:0.2,z:clamped.z,zoom:nextZoom},
      started:performance.now(),
      duration:560,
    };
    requestDraw();
  }
  function resetCamera(){panToPoint(0,0,defaultZoom);}
  function setQuality(mode:TownQualityMode){
    if(disposed)return;
    qualityMode=mode;
    setResolution(mode);
    if(fxaa)fxaa.samples=mode==='high'?2:1;
    canvas.dataset.qualityMode=mode;
    fit(true);
    requestDraw();
  }
  function capturePostcard(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (disposed) {
        reject(new Error('Scene disposed'));
        return;
      }
      if (paused) {
        reject(new Error('Scene paused'));
        return;
      }
      const afterObserver = scene.onAfterRenderObservable.addOnce(() => {
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      });
      try {
        requestDraw();
        scene.render();
      } catch (err) {
        scene.onAfterRenderObservable.remove(afterObserver);
        reject(err);
      }
    });
  }
  const syncVisibility=()=>{if(!paused&&inView&&visible){lastFrame=0;requestDraw();}else{engine.stopRenderLoop();window.clearTimeout(weatherWakeTimer);weatherWakeTimer=undefined;canvas.dataset.renderLoop='paused';}};
  const observer=new IntersectionObserver(([entry])=>{inView=!!entry?.isIntersecting;syncVisibility();if(!inView&&focusFlight){const complete=focusFlight.onCancel?undefined:focusFlight.onComplete;cancelFocus();complete?.();}});observer.observe(canvas);
  const onVisibility=()=>{visible=!document.hidden;syncVisibility();if(!visible&&focusFlight){const complete=focusFlight.onCancel?undefined:focusFlight.onComplete;cancelFocus();complete?.();}};document.addEventListener('visibilitychange',onVisibility);
  if(!paused&&inView&&visible){canvas.dataset.renderLoop='active';engine.runRenderLoop(render);}
  return {
    update,getCameraPose,setCameraPose,captureReturnView,focusPost,focusPlace,focusDiary,cancelFocus,setPaused,zoomBy,resetCamera,panToPoint,setQuality,pulseCompanion,getTargetAnchor,capturePostcard,
    dispose(){cancelFocus();disposed=true;window.clearTimeout(weatherWakeTimer);engine.stopRenderLoop(render);resize.disconnect();observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);canvas.removeEventListener('wheel',onWheel);canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerleave',onLeave);canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointerup',onUp);canvas.removeEventListener('pointercancel',onCancel);pointers.clear();pinch=undefined;down=undefined;for(const mat of hotGlassMatByBase.values())mat.dispose();hotGlassMatByBase.clear();ao?.dispose();atmosphere.dispose();seasons.dispose();weather.dispose();scene.dispose();engine.dispose();},
  };
}
