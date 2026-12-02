import { Router } from "express";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { requireFeature } from "../middleware/requireFeature";
import { validateBody, validateParams, validateQuery } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { auditMeta, sendOk, sendPage } from "../utils/http";
import { parsePagination } from "../utils/pagination";
import { requireAuthenticatedUser, requireInstitution } from "../utils/requireInstitution";
import { idParams } from "../validators/common";
import { budgetCreateSchema, budgetListQuery, budgetNoteSchema, budgetReviewSchema } from "../validators/budget.validators";
import * as service from "../services/budget.service";

const router=Router();
router.use(authenticate,requireFeature("budgets"));

router.get("/dashboard",authorize("budgets.read"),asyncHandler(async(req,res)=>
  sendOk(res,await service.budgetDashboard(requireInstitution(req)))
));
router.get("/",authorize("budgets.read"),validateQuery(budgetListQuery),asyncHandler(async(req,res)=>{
  const pagination=parsePagination(req);
  const result=await service.listBudgets(requireInstitution(req),pagination,{
    status:typeof req.query.status==="string"?req.query.status:undefined,
    fiscalYear:typeof req.query.fiscalYear==="string"?req.query.fiscalYear:undefined,
  });
  sendPage(res,result.items,result.total,pagination);
}));
router.post("/",authorize("budgets.manage"),validateBody(budgetCreateSchema),asyncHandler(async(req,res)=>
  sendOk(res,await service.createBudget(requireInstitution(req),requireAuthenticatedUser(req),req.body,auditMeta(req)),201)
));
router.get("/:id",authorize("budgets.read"),validateParams(idParams),asyncHandler(async(req,res)=>
  sendOk(res,await service.getBudgetDetails(requireInstitution(req),req.params.id))
));
router.put("/:id",authorize("budgets.manage"),validateParams(idParams),validateBody(budgetCreateSchema),asyncHandler(async(req,res)=>
  sendOk(res,await service.updateBudget(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))
));
router.post("/:id/submit",authorize("budgets.submit"),validateParams(idParams),validateBody(budgetNoteSchema),asyncHandler(async(req,res)=>
  sendOk(res,await service.submitBudget(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.note,auditMeta(req)))
));
router.post("/:id/review",authorize("budgets.approve"),validateParams(idParams),validateBody(budgetReviewSchema),asyncHandler(async(req,res)=>
  sendOk(res,await service.reviewBudget(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body,auditMeta(req)))
));
router.post("/:id/activate",authorize("budgets.activate"),validateParams(idParams),validateBody(budgetNoteSchema),asyncHandler(async(req,res)=>
  sendOk(res,await service.activateBudget(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.note,auditMeta(req)))
));
router.post("/:id/close",authorize("budgets.activate"),validateParams(idParams),validateBody(budgetNoteSchema),asyncHandler(async(req,res)=>
  sendOk(res,await service.closeBudget(requireInstitution(req),requireAuthenticatedUser(req),req.params.id,req.body.note,auditMeta(req)))
));
router.get("/:id/events",authorize("budgets.read"),validateParams(idParams),validateQuery(budgetListQuery),asyncHandler(async(req,res)=>{
  const pagination=parsePagination(req);
  const result=await service.listBudgetEvents(requireInstitution(req),req.params.id,pagination);
  sendPage(res,result.items,result.total,pagination);
}));
export default router;
