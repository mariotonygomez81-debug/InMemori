"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PartnerCommissionSettlementPanel } from "@/components/admin/PartnerCommissionSettlementPanel";
import { YoutubeVideoManagementPanel } from "@/components/admin/YoutubeVideoManagementPanel";
import { RenderUploadReviewPanel } from "@/components/admin/RenderUploadReviewPanel";
import { PlanPricingPanel } from "@/components/admin/PlanPricingPanel";
import { CondolenceReportPanel } from "@/components/admin/CondolenceReportPanel";
import { SupportInbox } from "@/components/admin/SupportInbox";
import { OrderShipmentForm } from "@/components/admin/OrderShipmentForm";
import { AccountDeletionInbox } from "@/components/admin/AccountDeletionInbox";
import { RuntimeHealthPanel } from "@/components/admin/RuntimeHealthPanel";
import { AdminNavigation, type AdminTab } from "@/components/admin/AdminNavigation";

const OPERATIONS_TABS: AdminTab[] = ["overview","orders","memorials","moderation","support","commissions","videos","tools"];
const GLOBAL_TABS: AdminTab[] = [...OPERATIONS_TABS,"users","access","audit","render-review","plans","privacy"];

type Metrics = {
  totalOrders:number; verifiedPaidOrders:number; pendingPaymentOrders:number; paymentExceptionOrders:number;
  totalMemorials:number; publishedMemorials:number; previewDrafts:number; inconsistentMemorialStates:number;
  failedRenders:number; registeredUsers:number;
};
type Order = {
  id:string; user_id:string; status:string; amount_ars:number; paid_at:string|null;
  mp_provider_status:string|null; tracking_code:string|null; tracking_carrier:string|null; tracking_url:string|null; created_at:string;
  plans:{name?:string;slug?:string}|null; customer:{full_name:string|null;email:string|null}|null;
  paymentVerified:boolean;
};
type Memorial = {
  id:string;slug:string;full_name:string;category:string;is_public:boolean;
  is_preview_draft:boolean;published_at:string|null;created_at:string;ownerName:string;
  plateEligible:boolean;plateReady:boolean;
};
type User = {
  id:string;full_name:string|null;email:string|null;role:string;created_at:string;
  adminAccess:{access_level:string;scope:string;revoked_at:string|null}|null;
};
type AuditEvent = {id:string;actor_id:string;action:string;target_type:string;target_id:string|null;details:Record<string,unknown>;created_at:string};

const money=(value:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(value);
const date=(value:string|null|undefined)=>{if(!value)return "Fecha no disponible";const timestamp=Date.parse(value);if(!Number.isFinite(timestamp))return "Fecha no disponible";return new Intl.DateTimeFormat("es-AR",{dateStyle:"medium",timeStyle:"short"}).format(timestamp);};
const paymentStatusLabel=(order:Pick<Order,"paymentVerified"|"mp_provider_status">)=>{
  if(order.paymentVerified)return "Verificado";
  if(order.mp_provider_status==="refunded")return "Reembolsado · revisión";
  if(order.mp_provider_status==="partially_refunded")return "Reembolso parcial · revisión";
  if(order.mp_provider_status==="charged_back")return "Contracargo · revisión";
  if(order.mp_provider_status==="rejected")return "Rechazado";
  if(order.mp_provider_status==="cancelled")return "Cancelado";
  if(order.mp_provider_status==="in_mediation")return "En mediación";
  if(order.mp_provider_status==="pending"||order.mp_provider_status==="in_process"||order.mp_provider_status==="authorized")return "En proceso";
  return "Sin confirmar";
};
const orderStatusLabel=(status:string)=>({
  draft:"Borrador de orden",pending_payment:"Pago pendiente",paid:"Pago verificado",
  queued_render:"En cola de producción",ready_to_print:"Lista para imprimir",
  printed:"Impreso",shipped:"Despachado"
} as Record<string,string>)[status]??"Estado no reconocido";
const memorialCategoryLabel=(category:string)=>({person:"Persona",pet:"Mascota",historical:"Histórico"} as Record<string,string>)[category]??"Categoría no reconocida";


export function AdminConsole({accessScope,currentUserId,initialTab}:{accessScope:"operations"|"global";currentUserId:string;initialTab:AdminTab}) {
  const router=useRouter();
  const searchParams=useSearchParams();
  const allowedTabs=accessScope==="global"?GLOBAL_TABS:OPERATIONS_TABS;
  const [metrics,setMetrics]=useState<Metrics|null>(null);
  const [loading,setLoading]=useState(true);
  const [orders,setOrders]=useState<Order[]>([]);
  const [ordersHasMore,setOrdersHasMore]=useState(false);
  const [ordersNextOffset,setOrdersNextOffset]=useState(0);
  const [ordersLoadingMore,setOrdersLoadingMore]=useState(false);
  const [ordersSearching,setOrdersSearching]=useState(false);
  const ordersRequestId=useRef(0);
  const [ordersAppliedQuery,setOrdersAppliedQuery]=useState("");
  const [memorialsHasMore,setMemorialsHasMore]=useState(false);
  const [memorialsNextOffset,setMemorialsNextOffset]=useState(0);
  const [memorialsLoadingMore,setMemorialsLoadingMore]=useState(false);
  const [memorialsSearching,setMemorialsSearching]=useState(false);
  const memorialsRequestId=useRef(0);
  const [memorialsAppliedQuery,setMemorialsAppliedQuery]=useState("");
  const [orderStatusFilter,setOrderStatusFilter]=useState("all");
  const [memorials,setMemorials]=useState<Memorial[]>([]);
  const [users,setUsers]=useState<User[]>([]);
  const [usersHasMore,setUsersHasMore]=useState(false);
  const [usersNextOffset,setUsersNextOffset]=useState(0);
  const [usersLoadingMore,setUsersLoadingMore]=useState(false);
  const [usersQuery,setUsersQuery]=useState("");
  const [usersAppliedQuery,setUsersAppliedQuery]=useState("");
  const [usersSearching,setUsersSearching]=useState(false);
  const usersRequestId=useRef(0);
  const [audit,setAudit]=useState<AuditEvent[]>([]);
  const [auditHasMore,setAuditHasMore]=useState(false);
  const [auditNextOffset,setAuditNextOffset]=useState(0);
  const [auditLoadingMore,setAuditLoadingMore]=useState(false);
  const [auditSearching,setAuditSearching]=useState(false);
  const [auditActionFilter,setAuditActionFilter]=useState("");
  const [auditTargetTypeFilter,setAuditTargetTypeFilter]=useState("all");
  const [auditTargetIdFilter,setAuditTargetIdFilter]=useState("");
  const [auditAppliedFilters,setAuditAppliedFilters]=useState({action:"",targetType:"all",targetId:""});
  const auditRequestId=useRef(0);
  const [query,setQuery]=useState("");
  const [tab,setTab]=useState<AdminTab>(initialTab);
  const [showAllMetrics,setShowAllMetrics]=useState(false);
  const [selectedUser,setSelectedUser]=useState("");
  const [grantScope,setGrantScope]=useState<"operations"|"global">("operations");
  const [accessRequest,setAccessRequest]=useState<{action:"grant"|"revoke";userId:string}|null>(null);
  const accessDialogRef=useRef<HTMLElement|null>(null);
  const accessReturnFocusRef=useRef<HTMLElement|null>(null);
  const [accessReason,setAccessReason]=useState("");
  const [accessReasonError,setAccessReasonError]=useState("");
  const [busy,setBusy]=useState(false);
  const [plateBusyIds,setPlateBusyIds]=useState<Record<string,boolean>>({});
  const plateInFlightIds=useRef(new Set<string>());
  const [plateFeedback,setPlateFeedback]=useState<Record<string,{kind:"success"|"error";message:string}>>({});
  const [plateDownloads,setPlateDownloads]=useState<Record<string,{stl:string;svg:string;expiresAt:number}>>({});
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const loadRequestId=useRef(0);

  const load=useCallback(async()=>{
    const requestId=++loadRequestId.current;
    const currentUsersRequest=++usersRequestId.current;
    const currentAuditRequest=++auditRequestId.current;
    const currentOrdersRequest=++ordersRequestId.current;
    const currentMemorialsRequest=++memorialsRequestId.current;
    setOrdersLoadingMore(false);
    setOrdersSearching(false);
    setMemorialsLoadingMore(false);
    setMemorialsSearching(false);
    setAuditLoadingMore(false);
    setAuditSearching(false);
    setUsersLoadingMore(false);
    setUsersSearching(false);
    setLoading(true);
    setError("");
    try{
      const [overviewRes,ordersRes,memorialsRes]=await Promise.all([
        fetch("/api/admin/overview",{cache:"no-store"}),
        fetch("/api/admin/orders",{cache:"no-store"}),
        fetch("/api/admin/memorials",{cache:"no-store"})
      ]);
      const [overview,orderData,memorialData]=await Promise.all([overviewRes.json(),ordersRes.json(),memorialsRes.json()]);
      if(!overviewRes.ok||!ordersRes.ok||!memorialsRes.ok)throw new Error(overview.error||orderData.error||memorialData.error||"No se pudieron cargar los datos.");

      let nextUsers:User[]=[];
      let nextUsersHasMore=false;
      let nextUsersOffset=0;
      let nextAudit:AuditEvent[]=[];
      let nextAuditHasMore=false;
      let nextAuditOffset=0;
      if(accessScope==="global"){
        const [usersRes,auditRes]=await Promise.all([fetch("/api/admin/users?offset=0",{cache:"no-store"}),fetch("/api/admin/audit?offset=0",{cache:"no-store"})]);
        const [userData,auditData]=await Promise.all([usersRes.json(),auditRes.json()]);
        if(!usersRes.ok||!auditRes.ok)throw new Error(userData.error||auditData.error||"No se pudo cargar la administración global.");
        nextUsers=userData.users??[];
        nextUsersHasMore=Boolean(userData.hasMore);
        nextUsersOffset=Number(userData.nextOffset??nextUsers.length);
        nextAudit=auditData.events??[];
        nextAuditHasMore=Boolean(auditData.hasMore);
        nextAuditOffset=Number(auditData.nextOffset??nextAudit.length);
      }

      // Ignore responses from older refreshes before any response-derived state is changed.
      if(requestId!==loadRequestId.current)return;

      if(accessScope==="global"&&currentUsersRequest===usersRequestId.current){
        const eligible=nextUsers.find(item=>item.id!==currentUserId);
        setSelectedUser(currentSelected=>!currentSelected||currentSelected===currentUserId||!nextUsers.some(item=>item.id===currentSelected)
          ?eligible?.id??""
          :currentSelected);
      }

      // Commit one coherent snapshot only after every required endpoint succeeds.
      setMetrics(overview.metrics);
      if(currentOrdersRequest===ordersRequestId.current){
        setOrders(orderData.orders??[]);
        setOrdersHasMore(Boolean(orderData.hasMore));
        setOrdersNextOffset(Number(orderData.nextOffset??(orderData.orders??[]).length));
        setOrdersAppliedQuery("");
      }
      if(currentMemorialsRequest===memorialsRequestId.current){
        setMemorials(memorialData.memorials??[]);
        setMemorialsHasMore(Boolean(memorialData.hasMore));
        setMemorialsNextOffset(Number(memorialData.nextOffset??(memorialData.memorials??[]).length));
        setMemorialsAppliedQuery("");
      }
      if(currentUsersRequest===usersRequestId.current){
        setUsers(nextUsers);
        setUsersHasMore(nextUsersHasMore);
        setUsersNextOffset(nextUsersOffset);
        setUsersQuery("");
        setUsersAppliedQuery("");
      }
      if(currentAuditRequest===auditRequestId.current){
        setAudit(nextAudit);
        setAuditHasMore(nextAuditHasMore);
        setAuditNextOffset(nextAuditOffset);
        setAuditAppliedFilters({action:"",targetType:"all",targetId:""});
      }
      setLoading(false);
    }catch(e){
      if(requestId!==loadRequestId.current)return;
      // Never leave old operational numbers visible as if they were freshly loaded.
      setMetrics(null);
      if(currentOrdersRequest===ordersRequestId.current){
        setOrders([]);
        setOrdersHasMore(false);
        setOrdersNextOffset(0);
      }
      if(currentMemorialsRequest===memorialsRequestId.current){
        setMemorials([]);
        setMemorialsHasMore(false);
        setMemorialsNextOffset(0);
      }
      if(currentUsersRequest===usersRequestId.current){
        setUsers([]);
        setUsersHasMore(false);
        setUsersNextOffset(0);
        setUsersAppliedQuery("");
      }
      if(currentAuditRequest===auditRequestId.current){
        setAudit([]);
        setAuditHasMore(false);
        setAuditNextOffset(0);
      }
      setError(e instanceof Error?e.message:"Error al cargar el panel.");
      setLoading(false);
    }
  },[accessScope,currentUserId]);

  useEffect(()=>{void load();},[load]);

  useEffect(()=>{
    const requested=searchParams.get("section");
    if(!requested){setTab("overview");return;}
    if(allowedTabs.includes(requested as AdminTab)){setTab(requested as AdminTab);return;}
    setTab("overview");
    router.replace("/admin?section=overview",{scroll:false});
  },[searchParams,allowedTabs,router]);

  function selectTab(next:AdminTab){
    if(!allowedTabs.includes(next))return;
    setTab(next);
    router.push("/admin?section="+next,{scroll:false});
  }

  async function searchAudit(action=auditActionFilter,targetType=auditTargetTypeFilter,targetId=auditTargetIdFilter) {
    const requestId=++auditRequestId.current;
    setAuditLoadingMore(false);
    setAuditSearching(true);
    setError("");
    const filters={action:action.trim(),targetType,targetId:targetId.trim()};
    try {
      const params=new URLSearchParams({offset:"0"});
      if(filters.action)params.set("action",filters.action);
      if(filters.targetType!=="all")params.set("targetType",filters.targetType);
      if(filters.targetId)params.set("targetId",filters.targetId);
      const response=await fetch(`/api/admin/audit?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(requestId!==auditRequestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo consultar la auditoría.");
      setAudit(data.events??[]);
      setAuditHasMore(Boolean(data.hasMore));
      setAuditNextOffset(Number(data.nextOffset??0));
      setAuditAppliedFilters(filters);
    } catch(cause) {
      if(requestId!==auditRequestId.current)return;
      setError(cause instanceof Error?cause.message:"No se pudo consultar la auditoría.");
    } finally {
      if(requestId===auditRequestId.current)setAuditSearching(false);
    }
  }

  async function loadMoreAudit() {
    if(auditLoadingMore||!auditHasMore)return;
    const requestId=auditRequestId.current;
    setAuditLoadingMore(true);
    setError("");
    try {
      const params=new URLSearchParams({offset:String(auditNextOffset)});
      if(auditAppliedFilters.action)params.set("action",auditAppliedFilters.action);
      if(auditAppliedFilters.targetType!=="all")params.set("targetType",auditAppliedFilters.targetType);
      if(auditAppliedFilters.targetId)params.set("targetId",auditAppliedFilters.targetId);
      const response=await fetch(`/api/admin/audit?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(requestId!==auditRequestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo cargar la siguiente página de auditoría.");
      setAudit(current=>{
        const known=new Set(current.map(event=>event.id));
        return [...current,...(data.events??[]).filter((event:AuditEvent)=>!known.has(event.id))];
      });
      setAuditHasMore(Boolean(data.hasMore));
      setAuditNextOffset(Number(data.nextOffset??auditNextOffset));
    } catch(cause) {
      if(requestId!==auditRequestId.current)return;
      setError(cause instanceof Error?cause.message:"No se pudo cargar la siguiente página de auditoría.");
    } finally {
      if(requestId===auditRequestId.current)setAuditLoadingMore(false);
    }
  }

  async function searchUsers(search=usersQuery) {
    const requestId=++usersRequestId.current;
    const normalized=search.trim();
    setUsersSearching(true);
    setUsersLoadingMore(false);
    setError("");
    try {
      const params=new URLSearchParams({offset:"0"});
      if(normalized)params.set("q",normalized);
      const response=await fetch(`/api/admin/users?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(requestId!==usersRequestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo buscar en el directorio de usuarios.");
      const nextUsers:User[]=data.users??[];
      setUsers(nextUsers);
      setUsersHasMore(Boolean(data.hasMore));
      setUsersNextOffset(Number(data.nextOffset??nextUsers.length));
      setUsersAppliedQuery(normalized);
      const eligible=nextUsers.find(item=>item.id!==currentUserId);
      setSelectedUser(currentSelected=>currentSelected!==currentUserId&&nextUsers.some(item=>item.id===currentSelected)
        ?currentSelected
        :eligible?.id??"");
    } catch(cause) {
      if(requestId!==usersRequestId.current)return;
      setError(cause instanceof Error?cause.message:"No se pudo buscar en el directorio de usuarios.");
    } finally {
      if(requestId===usersRequestId.current)setUsersSearching(false);
    }
  }

  async function loadMoreUsers() {
    if(usersLoadingMore||usersSearching||!usersHasMore)return;
    const requestId=usersRequestId.current;
    setUsersLoadingMore(true);
    setError("");
    try {
      const params=new URLSearchParams({offset:String(usersNextOffset)});
      if(usersAppliedQuery)params.set("q",usersAppliedQuery);
      const response=await fetch(`/api/admin/users?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(requestId!==usersRequestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudo cargar la siguiente página de usuarios.");
      setUsers(current=>{
        const known=new Set(current.map(user=>user.id));
        return [...current,...(data.users??[]).filter((user:User)=>!known.has(user.id))];
      });
      setUsersHasMore(Boolean(data.hasMore));
      setUsersNextOffset(Number(data.nextOffset??usersNextOffset));
    } catch(cause) {
      if(requestId!==usersRequestId.current)return;
      setError(cause instanceof Error?cause.message:"No se pudo cargar la siguiente página de usuarios.");
    } finally {
      if(requestId===usersRequestId.current)setUsersLoadingMore(false);
    }
  }

  async function searchDirectory(search=query,status=orderStatusFilter,target: "orders"|"memorials"=tab==="memorials"?"memorials":"orders") {
    const requestId=target==="orders"?++ordersRequestId.current:++memorialsRequestId.current;
    const isCurrent=()=>target==="orders"?requestId===ordersRequestId.current:requestId===memorialsRequestId.current;
    if(target==="orders"){
      setOrdersLoadingMore(false);
      setOrdersSearching(true);
    }else{
      setMemorialsLoadingMore(false);
      setMemorialsSearching(true);
    }
    setError("");
    const normalizedQuery=search.trim();
    try {
      const params=new URLSearchParams({offset:"0"});
      if(normalizedQuery)params.set("q",normalizedQuery);
      if(target==="orders"&&status!=="all")params.set("status",status);
      const response=await fetch(`/api/admin/${target}?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(!isCurrent())return;
      if(!response.ok)throw new Error(data.error||"No se pudo buscar en el directorio.");
      if(target==="orders"){
        setOrders(data.orders??[]);setOrdersHasMore(Boolean(data.hasMore));setOrdersNextOffset(Number(data.nextOffset??0));setOrdersAppliedQuery(normalizedQuery);
      }else{
        setMemorials(data.memorials??[]);setMemorialsHasMore(Boolean(data.hasMore));setMemorialsNextOffset(Number(data.nextOffset??0));setMemorialsAppliedQuery(normalizedQuery);
      }
    }catch(cause){
      if(isCurrent())setError(cause instanceof Error?cause.message:"No se pudo buscar en el directorio.");
    }finally{
      if(isCurrent()){
        if(target==="orders")setOrdersSearching(false);
        else setMemorialsSearching(false);
      }
    }
  }

  async function loadMoreOrders() {
    if(ordersLoadingMore||ordersSearching||loading||!ordersHasMore)return;
    const requestId=ordersRequestId.current;
    const appliedQuery=ordersAppliedQuery;
    const appliedStatus=orderStatusFilter;
    setOrdersLoadingMore(true);setError("");
    try{
      const params=new URLSearchParams({offset:String(ordersNextOffset)});
      if(appliedQuery)params.set("q",appliedQuery);
      if(appliedStatus!=="all")params.set("status",appliedStatus);
      const response=await fetch(`/api/admin/orders?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(requestId!==ordersRequestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudieron cargar más órdenes.");
      setOrders(current=>{const known=new Set(current.map(item=>item.id));return [...current,...(data.orders??[]).filter((item:Order)=>!known.has(item.id))];});
      setOrdersHasMore(Boolean(data.hasMore));setOrdersNextOffset(Number(data.nextOffset??ordersNextOffset));
    }catch(cause){
      if(requestId===ordersRequestId.current)setError(cause instanceof Error?cause.message:"No se pudieron cargar más órdenes.");
    }finally{
      if(requestId===ordersRequestId.current)setOrdersLoadingMore(false);
    }
  }

  async function loadMoreMemorials() {
    if(memorialsLoadingMore||memorialsSearching||loading||!memorialsHasMore)return;
    const requestId=memorialsRequestId.current;
    const appliedQuery=memorialsAppliedQuery;
    setMemorialsLoadingMore(true);setError("");
    try{
      const params=new URLSearchParams({offset:String(memorialsNextOffset)});
      if(appliedQuery)params.set("q",appliedQuery);
      const response=await fetch(`/api/admin/memorials?${params.toString()}`,{cache:"no-store"});
      const data=await response.json();
      if(requestId!==memorialsRequestId.current)return;
      if(!response.ok)throw new Error(data.error||"No se pudieron cargar más homenajes.");
      setMemorials(current=>{const known=new Set(current.map(item=>item.id));return [...current,...(data.memorials??[]).filter((item:Memorial)=>!known.has(item.id))];});
      setMemorialsHasMore(Boolean(data.hasMore));setMemorialsNextOffset(Number(data.nextOffset??memorialsNextOffset));
    }catch(cause){
      if(requestId===memorialsRequestId.current)setError(cause instanceof Error?cause.message:"No se pudieron cargar más homenajes.");
    }finally{
      if(requestId===memorialsRequestId.current)setMemorialsLoadingMore(false);
    }
  }

  async function runAction(url:string,method:string,body:unknown):Promise<boolean>{
    setBusy(true);setError("");setNotice("");
    try{
      const response=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"La operación no se pudo completar.");
      setNotice("Cambios guardados y registrados en auditoría.");await load();
      return true;
    }catch(e){setError(e instanceof Error?e.message:"No se pudo completar la operación.");return false;}
    finally{setBusy(false);}
  }

  useEffect(()=>{
    if(accessRequest){
      accessDialogRef.current?.querySelector<HTMLElement>("#admin-access-reason")?.focus();
      return;
    }
    accessReturnFocusRef.current?.focus();
    accessReturnFocusRef.current=null;
  },[accessRequest]);

  function openAccessRequest(action:"grant"|"revoke",userId:string){
    accessReturnFocusRef.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setAccessRequest({action,userId});
    setAccessReason("");
    setAccessReasonError("");
    setError("");
  }

  async function submitAccessRequest(){
    if(!accessRequest)return;
    const reasonCode=accessReason.trim();
    if(!/^[a-z][a-z0-9_]{2,39}$/.test(reasonCode)){
      setAccessReasonError("Usá entre 3 y 40 caracteres: empezá con minúscula y utilizá solo minúsculas, números o guion bajo.");
      return;
    }
    const succeeded=await runAction("/api/admin/access",accessRequest.action==="grant"?"POST":"DELETE",{userId:accessRequest.userId,...(accessRequest.action==="grant"?{scope:grantScope}:{}),reasonCode});
    if(succeeded)setAccessRequest(null);
  }

  async function generateQrPlate(memorialId:string) {
    if(plateInFlightIds.current.has(memorialId))return;
    plateInFlightIds.current.add(memorialId);
    setPlateBusyIds(current=>({...current,[memorialId]:true}));
    setPlateFeedback(current=>{const next={...current};delete next[memorialId];return next;});
    try {
      const response=await fetch(`/api/admin/memorials/${memorialId}/qr-plate`,{method:"POST",cache:"no-store"});
      const data=await response.json();
      if(!response.ok||!data.downloads?.stl||!data.downloads?.svg)throw new Error(data.error||"No se pudo generar la placa QR.");
      const expiresAt=Date.now()+60_000;
      setPlateDownloads(current=>({...current,[memorialId]:{stl:data.downloads.stl,svg:data.downloads.svg,expiresAt}}));
      window.setTimeout(()=>{
        setPlateDownloads(current=>{
          if(current[memorialId]?.expiresAt!==expiresAt)return current;
          const nextDownloads={...current};
          delete nextDownloads[memorialId];
          return nextDownloads;
        });
      },60_000);
      setPlateFeedback(current=>({...current,[memorialId]:{kind:"success",message:"Placa verificada. Los enlaces privados vencen en 60 segundos."}}));
    } catch(e) {
      setPlateFeedback(current=>({...current,[memorialId]:{kind:"error",message:e instanceof Error?e.message:"No se pudo generar la placa QR."}}));
    } finally {
      plateInFlightIds.current.delete(memorialId);
      setPlateBusyIds(current=>{const next={...current};delete next[memorialId];return next;});
    }
  }

  const filteredOrders=orders.filter(o=>orderStatusFilter==="all"||(orderStatusFilter==="payment_rejected"&&o.mp_provider_status==="rejected")||(orderStatusFilter==="payment_cancelled"&&o.mp_provider_status==="cancelled")||(orderStatusFilter==="payment_exception"&&["refunded","partially_refunded","charged_back"].includes(o.mp_provider_status??""))||o.status===orderStatusFilter);
  const filteredMemorials=memorials;
  const tabGroups=[
    {label:"General",items:[["overview","Resumen"],["orders","Órdenes"],["memorials","Homenajes"]] as Array<[typeof tab,string]>},
    {label:"Atención y comunidad",items:[["moderation","Denuncias"],["support","Soporte"],...(accessScope==="global"?[["privacy","Privacidad"] as [typeof tab,string]]:[])] as Array<[typeof tab,string]>},
    {label:"Operaciones",items:[["commissions","Comisiones B2B"],["videos","Videos YouTube"],["tools","Herramientas"]] as Array<[typeof tab,string]>},
    ...(accessScope==="global"?[{label:"Gobierno",items:[["users","Usuarios"],["access","Permisos"],["audit","Auditoría"],["render-review","Revisión MP4"],["plans","Planes y precios"]] as Array<[typeof tab,string]>}]:[])
  ];
  const currentLabel=tabGroups.flatMap(group=>group.items).find(([id])=>id===tab)?.[1]??"Resumen";
  const priorityItems=[
    {label:"Pagos con excepción",count:metrics?.paymentExceptionOrders,target:"orders" as AdminTab,detail:"Revisar estados de pago que requieren intervención."},
    {label:"Estados públicos inconsistentes",count:metrics?.inconsistentMemorialStates,target:"memorials" as AdminTab,detail:"Comprobar homenajes con estados de publicación contradictorios."},
    {label:"Renders con error",count:metrics?.failedRenders,target:"tools" as AdminTab,detail:"Consultar los procesos de contenido que informaron fallos."}
  ].filter(item=>(item.count??0)>0);

  return <div className="inmemori-admin-console mt-5 min-w-0 w-full max-w-full text-[#17232B]" aria-busy={loading}>
    <AdminNavigation groups={tabGroups} active={tab} onSelect={next=>{
      selectTab(next);
      requestAnimationFrame(()=>{
        const content=document.getElementById("admin-section-content");
        content?.focus({preventScroll:true});
        content?.scrollIntoView({block:"start",behavior:"instant"});
      });
    }} />
    <div className="inmemori-admin-content min-w-0" id="admin-section-content" tabIndex={-1}>
      <header className="inmemori-admin-content-heading">
        <div className="min-w-0">
          <p>InMemori · Centro de Administración</p>
          <h1>{currentLabel}</h1>
          <p className="inmemori-admin-section-position">Sección {tabGroups.flatMap(group=>group.items).findIndex(([id])=>id===tab)+1} de {tabGroups.reduce((total,group)=>total+group.items.length,0)}</p>
          <p className="inmemori-admin-section-context">{tabGroups.find(group=>group.items.some(([id])=>id===tab))?.label} · {accessScope==="global"?"Acceso global autorizado":"Acceso operativo autorizado"}</p>
        </div>
        <div className="inmemori-admin-heading-actions">
          <span className="inmemori-admin-scope-pill">{accessScope==="global"?"Gobierno global":"Operaciones"}</span>
          <button type="button" onClick={()=>void load()} disabled={busy||loading} aria-busy={loading}>
            {loading?"Actualizando…":"↻ Actualizar"}
          </button>
        </div>
      </header>
      <section className="inmemori-admin-overview-strip" aria-label="Indicadores operativos" aria-live="polite">
        <article><span>Órdenes registradas</span><strong>{loading&&metrics===null?"…":metrics?.totalOrders??"—"}</strong></article>
        <article><span>Pagos verificados</span><strong>{loading&&metrics===null?"…":metrics?.verifiedPaidOrders??"—"}</strong></article>
        <article><span>Historias registradas</span><strong>{loading&&metrics===null?"…":metrics?.totalMemorials??"—"}</strong></article>
        <article><span>Usuarios registrados</span><strong>{loading&&metrics===null?"…":metrics?.registeredUsers??"—"}</strong></article>
      </section>
    {error&&<p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {accessRequest&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-[#17232B]/55 p-3 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)setAccessRequest(null);}}>
      <section ref={accessDialogRef} role="dialog" aria-modal="true" aria-labelledby="access-reason-title" aria-describedby="access-reason-help" className="w-full max-w-md rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5 shadow-2xl sm:p-6" onKeyDown={event=>{if(event.key==="Escape"&&!busy){event.stopPropagation();setAccessRequest(null);return;}if(event.key==="Tab"){const focusable=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(element=>!element.hasAttribute("hidden")&&element.getAttribute("aria-hidden")!=="true");const first=focusable[0];const last=focusable[focusable.length-1];if(!first){event.preventDefault();return;}if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}}}>
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#A66B4B]">Seguridad de la plataforma</p>
        <h2 id="access-reason-title" className="mt-2 font-display text-2xl font-semibold">{accessRequest.action==="grant"?"Conceder acceso administrativo":"Revocar acceso administrativo"}</h2>
        <p id="access-reason-help" className="mt-2 text-sm leading-6 text-slate/65">El motivo se guardará en la auditoría. Escribí entre 3 y 40 caracteres: minúsculas, números y guion bajo; debe comenzar con una letra minúscula.</p>
        <form className="mt-5" onSubmit={event=>{event.preventDefault();void submitAccessRequest();}}>
          <label htmlFor="admin-access-reason" className="block text-sm font-semibold">Motivo de la operación</label>
          <input id="admin-access-reason" required minLength={3} maxLength={40} pattern="[a-z][a-z0-9_]{2,39}" value={accessReason} onChange={event=>{setAccessReason(event.target.value);setAccessReasonError("");}} aria-invalid={Boolean(accessReasonError)} aria-describedby={accessReasonError?"admin-access-reason-error":"access-reason-help"} className="mt-2 min-h-12 w-full rounded-xl border border-slate/20 bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#8B6845]" placeholder="ejemplo: soporte_operativo"/>
          {accessReasonError&&<p id="admin-access-reason-error" role="alert" className="mt-2 text-xs text-red-700">{accessReasonError}</p>}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={busy} onClick={()=>setAccessRequest(null)} className="min-h-11 rounded-xl border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">Cancelar</button>
            <button type="submit" disabled={busy||!accessReason.trim()} className="min-h-11 rounded-xl bg-[#17232B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Guardando…":accessRequest.action==="grant"?"Confirmar concesión":"Confirmar revocación"}</button>
          </div>
        </form>
      </section>
    </div>}
    {tab==="tools"&&<section className="mt-6"><RuntimeHealthPanel /><div className="mb-4"><h2 className="font-display text-2xl font-semibold">Centro de herramientas</h2><p className="mt-1 text-sm text-slate/60">Accesos operativos disponibles según tu nivel de autorización.</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Operación</p><h2 className="mt-2 font-display text-xl font-semibold">Pedidos y producción</h2><p className="mt-2 text-sm text-slate/60">Seguimiento de pedidos, validación de pago, despacho, placas QR y estado de renderizado.</p><button onClick={()=>selectTab("orders")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir órdenes →</button></article>
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Comunidad</p><h2 className="mt-2 font-display text-xl font-semibold">Homenajes y perfiles</h2><p className="mt-2 text-sm text-slate/60">Consultar el directorio y el estado de publicación sin acceder al contenido privado ni alterar consentimientos.</p><button onClick={()=>selectTab("memorials")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir directorio →</button></article>
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Comunidad</p><h2 className="mt-2 font-display text-xl font-semibold">Moderación de condolencias</h2><p className="mt-2 text-sm text-slate/60">Revisar denuncias y solicitudes de moderación sin alterar el control de publicación de cada titular.</p><button onClick={()=>selectTab("moderation")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir moderación →</button></article>
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Atención</p><h2 className="mt-2 font-display text-xl font-semibold">Centro de soporte</h2><p className="mt-2 text-sm text-slate/60">Responder consultas privadas y actualizar su seguimiento.</p><button onClick={()=>selectTab("support")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir soporte →</button></article>
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Multimedia</p><h2 className="mt-2 font-display text-xl font-semibold">Videos y procesamiento</h2><p className="mt-2 text-sm text-slate/60">Consultar sincronización de videos autorizados y operaciones de renderizado.</p><button onClick={()=>selectTab("videos")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir videos →</button></article>
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Red comercial</p><h2 className="mt-2 font-display text-xl font-semibold">Aliados y comisiones</h2><p className="mt-2 text-sm text-slate/60">Consultar liquidaciones B2B registradas y sus respaldos de auditoría.</p><button onClick={()=>selectTab("commissions")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir comisiones →</button></article>
      {accessScope==="global"&&<article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Gobierno</p><h2 className="mt-2 font-display text-xl font-semibold">Directorio de usuarios</h2><p className="mt-2 text-sm text-slate/60">Consultar cuentas, tipo de perfil y acceso administrativo vigente.</p><button onClick={()=>selectTab("users")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir usuarios →</button></article>}
      {accessScope==="global"&&<article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Autorización</p><h2 className="mt-2 font-display text-xl font-semibold">Permisos administrativos</h2><p className="mt-2 text-sm text-slate/60">Conceder o revocar acceso de operaciones o global con motivo y auditoría.</p><button onClick={()=>selectTab("access")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Gestionar permisos →</button></article>}
      {accessScope==="global"&&<article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Control</p><h2 className="mt-2 font-display text-xl font-semibold">Auditoría global</h2><p className="mt-2 text-sm text-slate/60">Revisar eventos administrativos y cambios de permisos.</p><button onClick={()=>selectTab("audit")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir auditoría →</button></article>}
      {accessScope==="global"&&<article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Producción</p><h2 className="mt-2 font-display text-xl font-semibold">Revisión de archivos MP4</h2><p className="mt-2 text-sm text-slate/60">Revisar entregas de render privadas y registrar decisiones administrativas.</p><button onClick={()=>selectTab("render-review")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir revisión MP4 →</button></article>}
      {accessScope==="global"&&<article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Privacidad</p><h2 className="mt-2 font-display text-xl font-semibold">Solicitudes de privacidad</h2><p className="mt-2 text-sm text-slate/60">Consultar solicitudes de exportación y eliminación y su estado de tratamiento.</p><button onClick={()=>selectTab("privacy")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Abrir privacidad →</button></article>}
      {accessScope==="global"&&<article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Catálogo</p><h2 className="mt-2 font-display text-xl font-semibold">Planes y precios</h2><p className="mt-2 text-sm text-slate/60">Consultar y actualizar precios para nuevas órdenes, con autorización global y auditoría.</p><button onClick={()=>selectTab("plans")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Administrar planes →</button></article>}
      <article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><p className="text-xs font-bold uppercase tracking-wider text-[#A66B4B]">Estado</p><h2 className="mt-2 font-display text-xl font-semibold">Resumen de plataforma</h2><p className="mt-2 text-sm text-slate/60">Indicadores de actividad, órdenes, usuarios, homenajes y trabajos con errores.</p><button onClick={()=>selectTab("overview")} className="mt-4 text-sm font-semibold text-amber-800 hover:underline">Ver indicadores →</button></article>
      <p className="sm:col-span-2 xl:col-span-3 rounded-xl bg-slate/5 p-4 text-xs leading-5 text-slate/60">Las integraciones, credenciales, despliegues, cambios de base de datos y políticas de privacidad no se modifican desde accesos de lectura. Se habilitarán únicamente con herramientas seguras, permisos específicos y auditoría; no se exponen controles simulados.</p>
    </div></section>}
    {tab==="users"&&accessScope==="global"&&<section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-2xl font-semibold">Directorio de usuarios</h2><p role="status" aria-live="polite" aria-atomic="true" className="mt-1 text-xs text-slate/50">{users.length} usuarios cargados{usersHasMore?" · hay más resultados": " · resultados completos para la búsqueda"}</p></div><div className="flex w-full gap-2 sm:max-w-lg"><input value={usersQuery} onChange={e=>setUsersQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void searchUsers();}} maxLength={120} placeholder="Buscar nombre, correo o UUID" aria-label="Buscar usuarios por nombre, correo o identificador" className="min-w-0 flex-1 rounded-xl border border-slate/15 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E]"/><button type="button" onClick={()=>void searchUsers()} disabled={usersSearching} className="min-h-10 rounded-xl bg-[#17232B] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#29413B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E] disabled:opacity-50">{usersSearching?"Buscando…":"Buscar"}</button></div></div><p className="mt-2 text-xs text-slate/50">La búsqueda se aplica en el servidor sobre nombre, correo o UUID; «Cargar más» conserva el criterio.</p>{usersAppliedQuery&&<button type="button" onClick={()=>{setUsersQuery("");void searchUsers("");}} disabled={usersSearching||usersLoadingMore} className="mt-3 min-h-10 rounded-xl border border-[#4A5D4E]/25 bg-white px-4 py-2 text-sm font-semibold text-[#263A34] transition hover:border-[#4A5D4E]/50 hover:bg-[#F5F2EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E] disabled:cursor-not-allowed disabled:opacity-50">Ver todos los usuarios</button>}<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b text-xs text-slate/55"><th className="p-3">Usuario</th><th className="p-3">Perfil</th><th className="p-3">Acceso administrativo</th><th className="p-3">Alta</th></tr></thead><tbody>{users.map(u=><tr key={u.id} className="border-b border-slate/5"><td className="p-3"><p className="font-semibold">{u.full_name||"Usuario"}</p><p className="text-xs text-slate/55">{u.email||u.id}</p></td><td className="p-3">{u.role==="admin"?"Administrador":"Usuario"}</td><td className="p-3">{u.adminAccess&&!u.adminAccess.revoked_at?(u.adminAccess.scope==="global"?"Administrador · Global":"Administrador · Operaciones"):"Usuario estándar"}</td><td className="p-3"><time dateTime={u.created_at}>{date(u.created_at)}</time></td></tr>)}</tbody></table>{!users.length&&<p className="p-5 text-sm text-slate/55">{usersSearching?"Buscando usuarios…":loading?"Cargando usuarios…":"No hay usuarios para este criterio."}</p>}</div>{usersHasMore&&<button type="button" onClick={()=>void loadMoreUsers()} disabled={usersLoadingMore||usersSearching} className="mt-4 min-h-10 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E] disabled:opacity-50">{usersLoadingMore?"Cargando usuarios…":"Cargar más usuarios"}</button>}<p className="mt-3 text-xs text-slate/50">No permite suplantar cuentas ni cambiar contraseñas de terceros. Los permisos se gestionan en la sección Permisos y quedan auditados.</p></section>}
    {tab==="overview"&&<section className="mt-5 space-y-4" aria-label="Resumen de plataforma">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#A66B4B]">VISTA GENERAL</p><h2 className="mt-1 font-display text-2xl font-semibold">Estado de la plataforma</h2><p className="mt-1 text-sm text-slate/60">Indicadores principales y actividad registrada.</p></div><span role="status" aria-live="polite" aria-atomic="true" className="rounded-full border border-[#4A5D4E]/15 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate/60">{loading?"Actualizando datos":"Datos del servidor"}</span></div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {([
          ["Órdenes",metrics?.totalOrders,"#17232B","orders","Abrir órdenes registradas"],
          ["Pagos verificados",metrics?.verifiedPaidOrders,"#4A5D4E","orders","Abrir órdenes y pagos verificados"],
          ["Homenajes",metrics?.totalMemorials,"#8B6845","memorials","Abrir directorio de homenajes"],
          ["Usuarios",metrics?.registeredUsers,"#596B72",accessScope==="global"?"users":"overview",accessScope==="global"?"Abrir directorio de usuarios":"Los usuarios se consultan desde el acceso global"]
        ] as const).map(([label,value,tone,target,description])=><button type="button" key={label} onClick={()=>selectTab(target)} aria-label={description} title={description} className="min-w-0 rounded-2xl border border-[#4A5D4E]/15 bg-[#FAF9F6] p-3 text-left shadow-[0_14px_35px_-30px_rgba(23,35,43,.5)] transition hover:border-[#8B6845]/45 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845] sm:p-4"><span className="flex min-h-9 items-start justify-between gap-2 text-xs font-semibold leading-5 text-slate/60"><span>{label}</span><span aria-hidden="true" className="text-[#8B6845]">↗</span></span><span className="mt-1 block text-3xl font-semibold tabular-nums" style={{color:String(tone)}}>{value??(loading?"…":"—")}</span></button>)}
      </div>
      <section aria-label="Revisión prioritaria" aria-live="polite" aria-atomic="true" className="rounded-2xl border border-[#B88655]/25 bg-[#F7F1E7] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8B6845]">ATENCIÓN OPERATIVA</p><h3 className="mt-1 font-display text-lg font-semibold">Revisión prioritaria</h3><p className="text-xs text-slate/60">Incidencias detectadas en los indicadores del servidor, con acceso directo a su área.</p></div>
          <span className="rounded-full border border-[#8B6845]/20 bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#6E5037]">{metrics===null?(loading?"Consultando…":"Sin datos"):priorityItems.length?priorityItems.length+" áreas para revisar":"Sin incidencias detectadas"}</span>
        </div>
        {metrics===null?<p role="status" className="mt-3 rounded-xl bg-white/70 p-3 text-sm text-slate/60">{loading?"Cargando señales operativas…":"No hay datos operativos disponibles."}</p>:priorityItems.length===0?<p role="status" className="mt-3 rounded-xl bg-white/70 p-3 text-sm text-[#365B43]">No se detectan excepciones de pago, estados públicos inconsistentes ni renders fallidos en los indicadores actuales.</p>:<ul className="mt-3 grid gap-2 xl:grid-cols-3">{priorityItems.map(item=><li key={item.label} className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-[#8B6845]/15 bg-white/90 p-3"><div><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-[#263A34]">{item.label}</p><strong className="text-xl tabular-nums text-[#8B6845]">{item.count}</strong></div><p className="mt-1 text-xs leading-5 text-slate/60">{item.detail}</p></div><button type="button" onClick={()=>selectTab(item.target)} aria-label={"Revisar "+item.label} className="min-h-10 self-start rounded-lg border border-[#8B6845]/25 px-3 py-2 text-xs font-bold text-[#6E5037] transition hover:bg-[#F7F1E7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]">Abrir revisión <span aria-hidden="true">→</span></button></li>)}</ul>}
      </section>
      <div className="rounded-2xl border border-[#4A5D4E]/15 bg-[#FAF9F6] p-4">
        <div><h3 className="font-display text-lg font-semibold">Accesos operativos</h3><p className="text-xs text-slate/55">Abrí directamente las áreas de trabajo más utilizadas.</p></div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {([
            ["orders","Órdenes"],
            ["memorials","Homenajes"],
            ["moderation","Denuncias"],
            ["support","Soporte"],
            ["commissions","Comisiones B2B"],
            ["videos","Videos YouTube"],
            ["tools","Herramientas"]
          ] as const).map(([target,label])=><button key={target} type="button" onClick={()=>selectTab(target)} className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-[#4A5D4E]/15 bg-white px-3 py-3 text-left text-xs font-semibold text-[#263A34] transition hover:border-[#4A5D4E]/35 hover:bg-[#F5F2EB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A5D4E]"><span>{label}</span><span aria-hidden="true">→</span></button>)}
        </div>
      </div>
      {accessScope==="global"&&<div className="rounded-2xl border border-[#B88655]/25 bg-gradient-to-br from-[#F7F1E7] to-[#FAF9F6] p-4" aria-label="Accesos de gobierno">
        <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8B6845]">GOBIERNO Y CONFIANZA</p><h3 className="mt-1 font-display text-lg font-semibold">Control global de la plataforma</h3><p className="text-xs text-slate/60">Accesos directos a cuentas, autorizaciones, trazabilidad y cumplimiento.</p></div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {([
            ["users","Usuarios","Consultar cuentas y perfiles"],
            ["access","Permisos","Gestionar accesos auditados"],
            ["audit","Auditoría","Revisar cambios administrativos"],
            ["privacy","Privacidad","Atender solicitudes de titulares"],
            ["plans","Planes","Administrar catálogo y precios"],
            ["render-review","Archivos MP4","Revisar entregas privadas"]
          ] as const).map(([target,label,description])=><button key={target} type="button" onClick={()=>selectTab(target)} aria-label={"Abrir "+label+": "+description} className="flex min-h-[76px] flex-col items-start justify-between gap-2 rounded-xl border border-[#B88655]/20 bg-white/90 px-3 py-3 text-left transition hover:border-[#8B6845]/50 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B6845]"><span className="text-xs font-bold text-[#263A34]">{label}</span><span className="text-[10px] leading-4 text-slate/55">{description}</span></button>)}
        </div>
      </div>}
      <div className="rounded-2xl border border-[#4A5D4E]/15 bg-[#FAF9F6] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-display text-lg font-semibold">Más indicadores</h3><p className="text-xs text-slate/55">Pagos, publicaciones y procesos de contenido.</p></div><button type="button" onClick={()=>setShowAllMetrics(value=>!value)} aria-expanded={showAllMetrics} className="min-h-10 rounded-full border border-[#4A5D4E]/20 bg-white px-4 py-2 text-xs font-bold text-[#263A34]">{showAllMetrics?"Ocultar indicadores":"Ver indicadores"}</button></div>
        {showAllMetrics&&<div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-3">
          {[
            ["Pagos pendientes",metrics?.pendingPaymentOrders],["Pagos con excepción",metrics?.paymentExceptionOrders],
            ["Perfiles publicados",metrics?.publishedMemorials],["Borradores privados",metrics?.previewDrafts],
            ["Estados públicos inconsistentes",metrics?.inconsistentMemorialStates],["Renders con error",metrics?.failedRenders]
          ].map(([label,value])=><article key={String(label)} className="min-w-0 rounded-xl border border-[#17232B]/10 bg-white/80 p-3"><p className="text-xs leading-5 text-slate/60">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value??(loading?"…":"—")}</p></article>)}
        </div>}
      </div>
      <div className="rounded-2xl border border-[#4A5D4E]/15 bg-[#172B29] p-4 text-[#FAF8F5]"><h3 className="font-display text-lg font-semibold">Reglas de operación</h3><ul className="mt-3 grid gap-2 text-xs leading-5 text-white/75 sm:grid-cols-2"><li>• Los pagos se confirman mediante verificación de Mercado Pago.</li><li>• El panel no modifica pagos ni ejecuta reembolsos.</li><li>• Los consentimientos y contenidos privados pertenecen a sus titulares.</li><li>• Los cambios administrativos quedan sujetos a permisos y auditoría.</li></ul></div>
    </section>}
    {tab==="orders"&&<section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-2xl font-semibold">Órdenes y logística</h2><p className="mt-1 text-xs text-slate/50">{filteredOrders.length} órdenes cargadas · resultados paginados</p></div><div className="flex w-full flex-col gap-2 sm:max-w-md"><div className="flex gap-2"><input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!loading&&!ordersSearching)void searchDirectory(query,orderStatusFilter,"orders");}} placeholder="Buscar comprador, correo, orden o seguimiento" className="min-w-0 flex-1 rounded-xl border border-slate/15 px-3 py-2 text-sm"/><button type="button" onClick={()=>void searchDirectory(query,orderStatusFilter,"orders")} disabled={loading||ordersSearching} className="rounded-xl bg-[#17232B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Buscar</button></div><label className="flex items-center gap-2 text-xs font-semibold text-slate/60">Estado de orden<select disabled={loading||ordersSearching} value={orderStatusFilter} onChange={e=>{setOrderStatusFilter(e.target.value);void searchDirectory(query,e.target.value,"orders");}} className="min-h-10 flex-1 rounded-xl border border-slate/15 bg-white px-3 text-sm text-[#17232B]"><option value="all">Todos los estados</option><option value="draft">Borrador</option><option value="pending_payment">Pago pendiente / en proceso</option><option value="payment_rejected">Pago rechazado</option><option value="payment_cancelled">Pago cancelado</option><option value="payment_exception">Reembolsos y contracargos · revisión</option><option value="paid">Pago verificado</option><option value="queued_render">En producción</option><option value="ready_to_print">Lista para imprimir</option><option value="printed">Impreso</option><option value="shipped">Despachado</option></select></label></div></div>
      <div className="mt-4 grid gap-3 lg:hidden">{filteredOrders.map(order=><article key={order.id} className="min-w-0 rounded-2xl border border-[#17232B]/10 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{order.customer?.full_name||"Cliente"}</p><p className="mt-1 break-all text-xs text-slate/55">{order.customer?.email||order.id.slice(0,8)}</p></div><span className="shrink-0 rounded-full bg-[#F2EEE6] px-2.5 py-1 text-[11px] font-semibold text-[#76502F]">{orderStatusLabel(order.status)}</span></div><dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate/10 pt-3 text-sm"><div><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate/45">Plan</dt><dd className="mt-1 font-medium">{order.plans?.name??"—"}</dd></div><div><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate/45">Importe</dt><dd className="mt-1 font-semibold tabular-nums">{money(Number(order.amount_ars))}</dd></div><div className="col-span-2"><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate/45">Pago</dt><dd className={order.paymentVerified?"mt-1 font-semibold text-emerald-700":["refunded","partially_refunded","charged_back"].includes(order.mp_provider_status??"")?"mt-1 font-semibold text-red-700":"mt-1 font-semibold text-amber-700"}>{paymentStatusLabel(order)}</dd></div></dl>{order.tracking_code&&<div className="mt-3 rounded-xl bg-[#F7F5F0] p-3 text-xs text-slate/65">{order.tracking_carrier&&<p>{order.tracking_carrier}</p>}<p className="mt-1 break-all">Seguimiento: {order.tracking_code}</p>{order.tracking_url&&/^https:\/\//i.test(order.tracking_url)&&<a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-9 items-center font-semibold underline">Abrir rastreo</a>}</div>}<div className="mt-3">{order.paymentVerified&&order.status==="ready_to_print"?<button disabled={busy} onClick={()=>void runAction(`/api/admin/orders/${order.id}`,"PATCH",{action:"mark_printed"})} className="min-h-10 rounded-xl bg-[#17232B] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Marcar impreso</button>:order.paymentVerified&&order.status==="printed"?<OrderShipmentForm orderId={order.id} onSaved={load}/>:<span className="text-xs text-slate/45">Sin acción disponible</span>}</div></article>)}</div><div className="mt-4 hidden overflow-x-auto lg:block"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs text-slate/55"><th className="p-3">Orden / comprador</th><th className="p-3">Plan</th><th className="p-3">Importe</th><th className="p-3">Pago</th><th className="p-3">Estado logístico</th><th className="p-3">Acción</th></tr></thead><tbody>{filteredOrders.map(order=><tr key={order.id} className="border-b border-slate/5"><td className="p-3"><p className="font-semibold">{order.customer?.full_name||"Cliente"}</p><p className="text-xs text-slate/55">{order.customer?.email||order.id.slice(0,8)}</p></td><td className="p-3">{order.plans?.name??"—"}</td><td className="p-3">{money(Number(order.amount_ars))}</td><td className="p-3"><span className={order.paymentVerified?"text-emerald-700":["refunded","partially_refunded","charged_back"].includes(order.mp_provider_status??"")?"text-red-700":"text-amber-700"}>{paymentStatusLabel(order)}</span></td><td className="p-3"><span>{orderStatusLabel(order.status)}</span>{order.tracking_code&&<div className="mt-1 text-xs text-slate/55">{order.tracking_carrier&&<p>{order.tracking_carrier}</p>}<p>Seguimiento: {order.tracking_code}</p>{order.tracking_url&&/^https:\/\//i.test(order.tracking_url)&&<a href={order.tracking_url} target="_blank" rel="noopener noreferrer" className="underline">Abrir rastreo</a>}</div>}</td><td className="p-3">{order.paymentVerified&&order.status==="ready_to_print"?<button disabled={busy} onClick={()=>void runAction(`/api/admin/orders/${order.id}`,"PATCH",{action:"mark_printed"})} className="rounded-full bg-[#17232B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Marcar impreso</button>:order.paymentVerified&&order.status==="printed"?<OrderShipmentForm orderId={order.id} onSaved={load}/>:<span className="text-xs text-slate/45">Sin acción disponible</span>}</td></tr>)}</tbody></table>{!filteredOrders.length&&<p className="p-6 text-sm text-slate/55">{loading||ordersSearching?"Buscando órdenes…":"No hay órdenes que coincidan."}</p>}</div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate/50">Búsqueda y filtros aplicados en servidor. Las excepciones de pago requieren revisión manual; este panel no ejecuta reembolsos, reversos ni liquidaciones.</p>{ordersHasMore&&<button type="button" onClick={()=>void loadMoreOrders()} disabled={ordersLoadingMore||ordersSearching||loading} className="min-h-10 rounded-xl border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{ordersLoadingMore?"Cargando…":"Cargar más órdenes"}</button>}</div>
    </section>}
    {tab==="memorials"&&<section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-2xl font-semibold">Directorio de homenajes</h2><div className="flex w-full gap-2 sm:max-w-md"><input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!loading&&!memorialsSearching)void searchDirectory(query,"all","memorials");}} placeholder="Buscar por homenaje, slug o titular" className="min-w-0 flex-1 rounded-xl border border-slate/15 px-3 py-2 text-sm"/><button type="button" onClick={()=>void searchDirectory(query,"all","memorials")} disabled={loading||memorialsSearching} className="rounded-xl bg-[#17232B] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Buscar</button></div></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead><tr className="border-b text-xs text-slate/55"><th className="p-3">Homenaje</th><th className="p-3">Titular</th><th className="p-3">Categoría</th><th className="p-3">Visibilidad</th><th className="p-3">Placa QR</th><th className="p-3">Creación</th></tr></thead><tbody>{filteredMemorials.map(m=><tr key={m.id} className="border-b border-slate/5"><td className="p-3"><p className="font-semibold">{m.full_name}</p><p className="text-xs text-slate/55">/{m.slug}</p></td><td className="p-3">{m.ownerName}</td><td className="p-3">{memorialCategoryLabel(m.category)}</td><td className="p-3">{m.is_public&&m.is_preview_draft?"Estado inconsistente":m.is_public&&m.published_at?"Publicado":m.is_preview_draft?"Borrador privado":"Privado"}</td><td className="p-3">{m.plateEligible?<div className="flex flex-col gap-2"><button disabled={Boolean(plateBusyIds[m.id])} onClick={()=>void generateQrPlate(m.id)} className="rounded-full border border-slate/20 px-3 py-2 text-xs font-semibold disabled:opacity-50">{Boolean(plateBusyIds[m.id])?"Generando…":m.plateReady?"Preparar descargas":"Generar placa QR"}</button>{plateDownloads[m.id]&&plateDownloads[m.id].expiresAt>Date.now()&&<div className="flex gap-3 text-xs font-semibold"><a className="underline" href={plateDownloads[m.id].stl} target="_blank" rel="noreferrer">STL</a><a className="underline" href={plateDownloads[m.id].svg} target="_blank" rel="noreferrer">SVG</a></div>}{plateFeedback[m.id]&&<p role="status" className={`text-xs ${plateFeedback[m.id].kind==="error"?"text-red-700":"text-emerald-700"}`}>{plateFeedback[m.id].message}</p>}</div>:<span className="text-xs text-slate/45">Requiere pago aprobado</span>}</td><td className="p-3"><time dateTime={m.created_at}>{date(m.created_at)}</time></td></tr>)}</tbody></table>{!filteredMemorials.length&&<p className="p-6 text-sm text-slate/55">{loading||memorialsSearching?"Buscando homenajes…":"No hay homenajes que coincidan."}</p>}</div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate/50">Directorio de solo lectura. La placa QR solo se genera para órdenes pagadas verificadas; no expone biografías, ubicación, galerías ni controles de consentimiento.</p>{memorialsHasMore&&<button type="button" onClick={()=>void loadMoreMemorials()} disabled={memorialsLoadingMore||memorialsSearching||loading} className="min-h-10 rounded-xl border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{memorialsLoadingMore?"Cargando…":"Cargar más homenajes"}</button>}</div></section>}
    {tab==="moderation"&&<CondolenceReportPanel />}
    {tab==="support"&&<SupportInbox />}
    {tab==="privacy"&&accessScope==="global"&&<AccountDeletionInbox />}
    {tab==="commissions"&&<PartnerCommissionSettlementPanel canManagePartners={accessScope==="global"} />}
    {tab==="videos"&&<YoutubeVideoManagementPanel />}
    {tab==="access"&&accessScope==="global"&&<section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]"><article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><h2 className="font-display text-2xl font-semibold">Conceder acceso</h2><p className="mt-2 text-sm text-slate/60">Solo usuarios existentes. El acceso operativo no incluye facultades sobre consentimientos ni pagos.</p><label className="mt-5 block text-sm font-medium">Usuario</label><select value={selectedUser} onChange={e=>setSelectedUser(e.target.value)} className="mt-2 w-full rounded-xl border border-slate/15 p-3 text-sm">{users.filter(u=>u.id!==currentUserId).map(u=><option key={u.id} value={u.id}>{u.full_name||u.email||u.id} · {u.email||u.id}</option>)}</select><p className="mt-2 text-xs text-slate/50">{users.length} usuarios cargados{usersHasMore?" · hay más usuarios por consultar":" · directorio completo"}. El selector incluye las páginas cargadas.</p><label className="mt-4 block text-sm font-medium">Alcance</label><select value={grantScope} onChange={e=>setGrantScope(e.target.value as "operations"|"global")} className="mt-2 w-full rounded-xl border border-slate/15 p-3 text-sm"><option value="operations">Operaciones de plataforma</option><option value="global">Alcance global · Todas las herramientas</option></select><button disabled={busy||!selectedUser} onClick={()=>openAccessRequest("grant",selectedUser)} className="mt-5 rounded-full bg-[#17232B] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">Conceder acceso</button></article><article className="rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5"><h2 className="font-display text-2xl font-semibold">Usuarios y permisos activos</h2><p className="mt-1 text-xs text-slate/50">Se muestran los permisos de los usuarios cargados; podés ampliar el directorio para consultar el resto.</p><div className="mt-4 space-y-3">{users.filter(u=>u.adminAccess&&!u.adminAccess.revoked_at).map(u=><div key={u.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#17232B]/10 pb-3"><div><p className="font-semibold">{u.full_name||"Usuario"}</p><p className="text-xs text-slate/55">{u.email} · {u.adminAccess?.scope==="global"?"Global":"Operaciones"}</p><p className="font-mono text-[10px] text-slate/45">{u.id}</p></div><button disabled={busy||u.id===currentUserId} onClick={()=>openAccessRequest("revoke",u.id)} className="rounded-full border border-red-200 px-3 py-2 text-xs font-semibold text-red-800 disabled:opacity-40">{u.id===currentUserId?"Tu acceso": "Revocar"}</button></div>)}{!users.some(u=>u.adminAccess&&!u.adminAccess.revoked_at)&&<p className="text-sm text-slate/55">No hay accesos administrativos activos en los usuarios cargados.</p>}</div></article><div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate/10 bg-white/70 p-3"><p className="text-xs text-slate/55">{users.length} usuarios consultados en esta sesión de administración.</p>{usersHasMore&&<button type="button" onClick={()=>void loadMoreUsers()} disabled={usersLoadingMore||loading} className="min-h-10 rounded-full border border-slate/20 px-4 py-2 text-sm font-semibold disabled:opacity-50">{usersLoadingMore?"Cargando usuarios…":"Cargar más usuarios para gestionar permisos"}</button>}</div></section>}
    {tab==="render-review"&&accessScope==="global"&&<RenderUploadReviewPanel />}
    {tab==="plans"&&accessScope==="global"&&<PlanPricingPanel />}
    {tab==="audit"&&accessScope==="global"&&<section className="mt-6 rounded-2xl border border-[#17232B]/10 bg-[#FAF9F6] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display text-2xl font-semibold">Auditoría administrativa</h2><p className="mt-2 text-sm text-slate/60">Registro append-only de cambios de acceso y transiciones logísticas. Consulta histórica paginada; no contiene mensajes ni contenido privado.</p></div><span className="rounded-full bg-slate/5 px-3 py-1 text-xs text-slate/60">{audit.length} eventos cargados{auditHasMore?" · hay más":""}</span></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-medium text-slate/65">Acción exacta<input value={auditActionFilter} onChange={e=>setAuditActionFilter(e.target.value)} maxLength={80} placeholder="admin_access.granted" className="mt-1 w-full rounded-lg border border-slate/15 bg-white px-3 py-2 text-sm"/></label>
        <label className="text-xs font-medium text-slate/65">Tipo de destino<select value={auditTargetTypeFilter} onChange={e=>setAuditTargetTypeFilter(e.target.value)} className="mt-1 w-full rounded-lg border border-slate/15 bg-white px-3 py-2 text-sm"><option value="all">Todos</option><option value="order">Orden</option><option value="user_access">Acceso de usuario</option><option value="platform">Plataforma</option></select></label>
        <label className="text-xs font-medium text-slate/65">ID de destino<input value={auditTargetIdFilter} onChange={e=>setAuditTargetIdFilter(e.target.value)} maxLength={36} placeholder="UUID del evento" className="mt-1 w-full rounded-lg border border-slate/15 bg-white px-3 py-2 text-sm"/></label>
        <div className="flex items-end"><button type="button" disabled={auditSearching} onClick={()=>void searchAudit()} className="w-full rounded-full bg-[#17232B] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{auditSearching?"Buscando…":"Aplicar filtros"}</button></div>
      </div>
      <p className="mt-2 text-xs text-slate/50">Los filtros se aplican en el servidor. El ID de destino debe ser un UUID válido.</p>
      <div className="mt-4 divide-y divide-slate/10">{audit.map(event=><div key={event.id} className="py-3"><p className="font-semibold">{event.action}</p><p className="text-xs text-slate/55">{event.target_type} · {event.target_id??"—"} · <time dateTime={event.created_at}>{date(event.created_at)}</time></p><p className="mt-1 text-xs text-slate/65">{JSON.stringify(event.details)}</p></div>)}</div>
      {!audit.length&&!auditSearching&&<p className="py-5 text-sm text-slate/55">No hay eventos para los filtros aplicados.</p>}
      {auditHasMore&&<div className="mt-4 flex justify-center"><button type="button" disabled={auditLoadingMore} onClick={()=>void loadMoreAudit()} className="rounded-full border border-slate/20 px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{auditLoadingMore?"Cargando…":"Cargar más eventos"}</button></div>}
    </section>}
    </div>
  </div>;
}
