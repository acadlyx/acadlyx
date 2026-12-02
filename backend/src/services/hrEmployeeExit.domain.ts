export type ExitStatus="SUBMITTED"|"IN_REVIEW"|"CLEARANCE_PENDING"|"SETTLEMENT_PENDING"|"REJECTED"|"COMPLETED"|"CANCELLED";
const transitions:Record<ExitStatus,readonly ExitStatus[]>={
 SUBMITTED:["IN_REVIEW","REJECTED","CANCELLED"],
 IN_REVIEW:["CLEARANCE_PENDING","REJECTED"],
 CLEARANCE_PENDING:["SETTLEMENT_PENDING","CANCELLED"],
 SETTLEMENT_PENDING:["COMPLETED"],
 REJECTED:[],COMPLETED:[],CANCELLED:[],
};
export function canTransitionExit(from:string,to:string):boolean{
 return Object.prototype.hasOwnProperty.call(transitions,from)&&transitions[from as ExitStatus].includes(to as ExitStatus);
}
export function calculateFinalSettlement(input:{
 unpaidSalary:number;leaveEncashment:number;gratuityAmount:number;bonusAmount:number;otherSettlement:number;deductions:number;recoveries:number;
}){
 const values=Object.values(input);
 if(values.some(value=>!Number.isFinite(value)||value<0))throw new Error("Settlement components must be zero or greater");
 const gross=values.slice(0,5).reduce((total,value)=>total+Math.round(value*100),0);
 const deductions=Math.round(input.deductions*100);
 const recoveries=Math.round(input.recoveries*100);
 const net=gross-deductions-recoveries;
 if(net<0)throw new Error("Deductions and recoveries cannot exceed gross settlement");
 return {grossSettlement:gross/100,netSettlement:net/100};
}
export function allRequiredClearanceComplete(items:Array<{isRequired:boolean;status:string}>):boolean{
 return items.filter(item=>item.isRequired).every(item=>item.status==="CLEARED"||item.status==="WAIVED");
}
