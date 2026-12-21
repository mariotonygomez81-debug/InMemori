import hashlib,threading,unittest
from copy import deepcopy
from workers.render_upload_reconciliation import reconcile_completed_render_uploads
JOB="22222222-2222-4222-8222-222222222222"; MEMORIAL="11111111-1111-4111-8111-111111111111"; CONTENT=b"same private mp4 bytes"
class Response:
    def __init__(self,data): self.data=data
class NotFound(Exception): status_code=404
class Bucket:
    def __init__(self,db): self.db=db
    def download(self,path):
        self.db.downloads.append(path)
        if self.db.read_error: raise RuntimeError("read unavailable")
        if path not in self.db.objects: raise NotFound()
        return self.db.objects[path]
class Storage:
    def __init__(self,db): self.db=db
    def from_(self,bucket): self.db.buckets.append(bucket); return Bucket(self.db)
class Rpc:
    def __init__(self,db,name,args): self.db,self.name,self.args=db,name,args
    def execute(self):
        if self.name=="claim_completed_render_storage_upload_intents":
            with self.db.lock:
                cur=self.args["p_after_created_at"]
                for row in self.db.rows:
                    if row.get("reference")==row["storage_path"]: row["state"]="referenced"
                eligible=[r for r in self.db.rows if r["state"] in {"pending","absent","read_uncertain"} and r["due"]
                    and (cur is None or (r["created_at"],r["job_id"],r["storage_path"])>(cur,self.args["p_after_job_id"],self.args["p_after_storage_path"]))]
                eligible.sort(key=lambda r:(r["created_at"],r["job_id"],r["storage_path"]))
                page=eligible[:self.args["p_limit"]]
                for row in page: row["lease"]=self.args["p_lease_token"]
                return Response([{k:r[k] for k in ("job_id","memorial_id","origin_claim_token","storage_path","sha256","byte_size","created_at")} for r in page])
        if self.name=="record_completed_render_storage_reconciliation":
            with self.db.lock:
                row=next(r for r in self.db.rows if r["job_id"]==self.args["p_job_id"] and r["storage_path"]==self.args["p_storage_path"])
                if row["lease"]!=self.args["p_lease_token"]: raise RuntimeError("lease stale")
                outcome=self.args["p_outcome"]
                if outcome=="identical": state="identical_manual_review"
                elif outcome=="different": state="different_manual_review"
                else:
                    row["attempts"]+=1
                    state="manual_review" if row["attempts"]>=5 else ("absent" if outcome=="absent" else "read_uncertain")
                    row["due"]=False
                row.update(state=state,lease=None,observed_sha256=self.args["p_observed_sha256"],observed_byte_size=self.args["p_observed_byte_size"])
                return Response(state)
        raise AssertionError(self.name)
class Database:
    def __init__(self,rows=None,objects=None):
        self.rows=deepcopy(rows or []); self.objects=objects or {}; self.read_error=False; self.downloads=[]; self.buckets=[]; self.lock=threading.Lock(); self.storage=Storage(self)
    def rpc(self,name,args): return Rpc(self,name,args)
def intent(index=0):
    token=f"33333333-3333-4333-8333-{index:012d}"; path=f"{MEMORIAL}/{JOB}/{token}.mp4"
    return {"job_id":JOB,"memorial_id":MEMORIAL,"origin_claim_token":token,"storage_path":path,"sha256":hashlib.sha256(CONTENT).hexdigest(),
        "byte_size":len(CONTENT),"created_at":f"2026-12-21T00:00:{index:02d}Z","state":"pending","due":True,"attempts":0,"lease":None}
class CompletedRenderReconciliationTests(unittest.TestCase):
    def test_absent_is_recorded_and_retryable(self):
        db=Database([intent()]); self.assertEqual(reconcile_completed_render_uploads(db)["absent"],1); self.assertEqual(db.rows[0]["state"],"absent")
    def test_identical_is_preserved_for_manual_review(self):
        row=intent(); db=Database([row],{row["storage_path"]:CONTENT}); self.assertEqual(reconcile_completed_render_uploads(db)["identical_manual_review"],1); self.assertEqual(db.objects[row["storage_path"]],CONTENT)
    def test_different_is_manual_review_and_never_overwritten(self):
        row=intent(); db=Database([row],{row["storage_path"]:b"different"}); self.assertEqual(reconcile_completed_render_uploads(db)["different_manual_review"],1); self.assertEqual(db.objects[row["storage_path"]],b"different")
    def test_uncertain_read_is_retained(self):
        db=Database([intent()]); db.read_error=True; self.assertEqual(reconcile_completed_render_uploads(db)["read_uncertain"],1)
    def test_referenced_path_is_not_downloaded_or_changed(self):
        row=intent(); row["reference"]=row["storage_path"]; db=Database([row],{row["storage_path"]:CONTENT})
        self.assertEqual(reconcile_completed_render_uploads(db)["checked"],0); self.assertEqual(db.rows[0]["state"],"referenced"); self.assertEqual(db.downloads,[])
    def test_keyset_pagination_processes_multiple_pages_once(self):
        rows=[intent(i) for i in range(5)]; db=Database(rows,{r["storage_path"]:CONTENT for r in rows})
        result=reconcile_completed_render_uploads(db,limit=5,page_size=2); self.assertEqual(result["checked"],5); self.assertEqual(result["identical_manual_review"],5); self.assertEqual(len(set(db.downloads)),5)
    def test_invalid_bounds_fail_closed(self):
        with self.assertRaises(ValueError): reconcile_completed_render_uploads(Database(),limit=101)
        with self.assertRaises(ValueError): reconcile_completed_render_uploads(Database(),page_size=1,limit=5)
    def test_contract_has_no_storage_mutations(self):
        import inspect
        from workers import render_upload_reconciliation as module
        source=inspect.getsource(module)
        for forbidden in (".upload(",".remove(",".update(",".delete("): self.assertNotIn(forbidden,source)
if __name__=="__main__": unittest.main()
