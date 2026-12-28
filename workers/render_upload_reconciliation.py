"""Durable, read-only reconciliation of prior MP4 upload intents after render completion."""
from __future__ import annotations
import hashlib, uuid
from typing import Any
import os
VIDEO_BUCKET=os.getenv("YOUTUBE_VIDEO_BUCKET","memorial-videos")
def _storage_object_not_found(error: Exception)->bool:
    for attribute in ("status_code","statusCode","status"):
        if str(getattr(error,attribute,""))=="404": return True
    return str(getattr(error,"code","")).lower() in {"not_found","object_not_found","nosuchkey"}
PAGE_SIZE=25
MAX_PAGES=4
LEASE_SECONDS=300
MAX_LIMIT=PAGE_SIZE*MAX_PAGES

def _valid_row(row: Any)->dict[str,Any]:
    if not isinstance(row,dict): raise RuntimeError("RENDER_UPLOAD_RECONCILIATION_ROW_INVALID")
    job,memorial,token,path,digest,size=(row.get(k) for k in ("job_id","memorial_id","origin_claim_token","storage_path","sha256","byte_size"))
    if (not all(isinstance(v,str) and v for v in (job,memorial,token,path))
        or path!=f"{memorial}/{job}/{token}.mp4" or not isinstance(digest,str) or len(digest)!=64
        or any(c not in "0123456789abcdef" for c in digest) or isinstance(size,bool)
        or not isinstance(size,int) or size<1 or not isinstance(row.get("created_at"),str)):
        raise RuntimeError("RENDER_UPLOAD_RECONCILIATION_ROW_INVALID")
    return row

def _observe(bucket: Any,path: str,digest: str,size: int):
    try: content=bucket.download(path)
    except Exception as error:
        if _storage_object_not_found(error): return "absent",None,None,None
        return "uncertain",None,None,"storage_read_failed"
    if not isinstance(content,(bytes,bytearray,memoryview)): return "uncertain",None,None,"storage_response_invalid"
    content=bytes(content); observed=hashlib.sha256(content).hexdigest(); length=len(content)
    return ("identical",observed,length,None) if observed==digest and length==size else ("different",observed,length,None)

def reconcile_completed_render_uploads(db: Any,*,limit: int=MAX_LIMIT,page_size: int=PAGE_SIZE,lease_seconds: int=LEASE_SECONDS)->dict[str,int]:
    """Inspect a bounded keyset-paginated batch; never mutate or delete Storage objects."""
    if not 1<=limit<=MAX_LIMIT: raise ValueError(f"limit must be between 1 and {MAX_LIMIT}")
    if not 1<=page_size<=PAGE_SIZE or limit>page_size*MAX_PAGES: raise ValueError("page_size/limit exceeds bounded pagination")
    if not 30<=lease_seconds<=900: raise ValueError("lease_seconds must be between 30 and 900")
    bucket=db.storage.from_(VIDEO_BUCKET)
    counts={"checked":0,"absent":0,"identical_manual_review":0,"different_manual_review":0,"read_uncertain":0,"manual_review":0,"lease_lost":0}
    after_created=after_job=after_path=None
    pages=(limit+page_size-1)//page_size
    for _ in range(pages):
        lease=str(uuid.uuid4())
        rows=db.rpc("claim_completed_render_storage_upload_intents",{
            "p_limit":min(page_size,limit-counts["checked"]),"p_lease_token":lease,"p_lease_seconds":lease_seconds,
            "p_after_created_at":after_created,"p_after_job_id":after_job,"p_after_storage_path":after_path}).execute().data
        if not isinstance(rows,list): raise RuntimeError("RENDER_UPLOAD_RECONCILIATION_RESPONSE_INVALID")
        if not rows: break
        for raw in rows:
            row=_valid_row(raw); after_created=row["created_at"]; after_job=row["job_id"]; after_path=row["storage_path"]
            outcome,digest,size,error_code=_observe(bucket,row["storage_path"],row["sha256"],row["byte_size"])
            try:
                result=db.rpc("record_completed_render_storage_reconciliation",{
                    "p_job_id":row["job_id"],"p_storage_path":row["storage_path"],"p_lease_token":lease,
                    "p_outcome":outcome,"p_observed_sha256":digest,"p_observed_byte_size":size,"p_error_code":error_code}).execute()
                state=result.data
                if isinstance(state,list) and state: state=state[0]
                if isinstance(state,dict): state=state.get("record_completed_render_storage_reconciliation")
                if state not in counts: raise RuntimeError("RENDER_UPLOAD_RECONCILIATION_STATE_INVALID")
                counts[state]+=1
            except Exception: counts["lease_lost"]+=1
            counts["checked"]+=1
            if counts["checked"]>=limit: break
        if len(rows)<page_size or counts["checked"]>=limit: break
    return counts
