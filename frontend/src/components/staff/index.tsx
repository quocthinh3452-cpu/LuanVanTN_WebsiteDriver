"use client";
import type {Screen} from "@/lib/types";
import {StaffDashboard} from "./Dashboard";
import {ScheduleAndTimecard} from "./ScheduleAndTimecard";
import {StaffKYC} from "./KycReview";
import {StaffCheckin} from "./CheckIn";
import {StaffCheckout} from "./CheckOut";
import {VehicleCondition} from "./VehicleCondition";
import {StaffProfile} from "./Profile";

export function StaffPage({screen}:{screen:Screen}){
 switch(screen.view){
  case "dashboard":return <StaffDashboard/>;
  case "profile":return <StaffProfile/>;
  case "simple":return <ScheduleAndTimecard/>;
  case "kyc-review":return <StaffKYC/>;
  case "checkin":return <StaffCheckin/>;
  case "checkout":return <StaffCheckout/>;
  case "vehicle-condition":return <VehicleCondition/>;
  default:return <StaffDashboard/>;
 }
}
