"use client";
import type {Screen} from "@/lib/types";
import {AdminDashboard} from "./Dashboard";
import {BranchAdmin} from "./BranchAdmin";
import {StaffAccounts} from "./StaffAccounts";
import {Categories} from "./Categories";
import {FleetTransfer} from "./FleetTransfer";
import {Blacklist} from "./Blacklist";
import {Settings} from "./Settings";
import {AIConfig} from "./AIConfig";
import {BannerView} from "./Banner";
import {AdminVoucher} from "./Voucher";
import {AdminReport} from "./Report";

export function AdminPage({screen}:{screen:Screen}){
 switch(screen.view){
  case "dashboard":return <AdminDashboard/>;
  case "branch-admin":return <BranchAdmin/>;
  case "staff-admin":return <StaffAccounts/>;
  case "catalog":return <Categories/>;
  case "fleet":return <FleetTransfer/>;
  case "blacklist":return <Blacklist/>;
  case "settings":return <Settings/>;
  case "ai":return <AIConfig/>;
  case "banner":return <BannerView/>;
  case "voucher":return <AdminVoucher/>;
  case "report":return <AdminReport/>;
  default:return <AdminDashboard/>;
 }
}
