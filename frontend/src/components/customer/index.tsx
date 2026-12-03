"use client";
import type {Screen} from "@/lib/types";
import {AccountProfile} from "../shared/AccountProfile";
import {PublicHome} from "./PublicHome";
import {SearchCars} from "./SearchCars";
import {DetailCar} from "./DetailCar";
import {BookVehicle} from "./BookVehicle";
import {Payment} from "./Payment";
import {History} from "./History";
import {KycProfile} from "./KycProfile";
import {Branches} from "./Branches";
import {ReviewTrip} from "./ReviewTrip";
import {Chat} from "./Chat";

export function CustomerPage({screen}:{screen:Screen}){
 switch(screen.view){
  case "home":return <PublicHome/>;
  case "search":return <SearchCars/>;
  case "profile":return screen.slug==="ho-so"?<AccountProfile role="customer"/>:<KycProfile/>;
  case "detail":return <DetailCar/>;
  case "booking":return <BookVehicle/>;
  case "quick":return <BookVehicle quick/>;
  case "payment":return <Payment/>;
  case "history":return <History/>;
  case "branches":return <Branches/>;
  case "review":return <ReviewTrip/>;
  case "chat":return <Chat/>;
  default:return <PublicHome/>;
 }
}
