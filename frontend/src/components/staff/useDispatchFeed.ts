"use client";

import { useEffect, useRef, useState } from "react";
import { tnDriveApi } from "@/lib/api";
import { useStore } from "../shared/Store";
import { mergeStaffApiBookings } from "./KycReview";

export function useDispatchFeed(
  paused: boolean,
  withShifts = false
) {
  const {
    session,
    authHeader,
    mutate,
    toast,
  } = useStore();

  const staff =
    session?.role === "staff"
      ? session.personId
      : "";

  const branch = session?.branchId ?? "";

  const viewer = staff + "/" + branch;

  const [loaded, setLoaded] = useState("");

  const store = useRef({ mutate, toast });

  useEffect(() => {
    store.current = { mutate, toast };
  });

  useEffect(() => {
    if (
      paused ||
      !authHeader ||
      !staff ||
      !/^b[1-9]\d*$/.test(branch)
    ) {
      return;
    }

    let live = true;
    let pending = false;
    let warned = false;

    async function refresh() {
      if (
        !live ||
        pending ||
        document.hidden ||
        !authHeader
      ) {
        return;
      }

      pending = true;

      try {
        const [rows, shifts] = await Promise.all([
          tnDriveApi.staffBookings(
            authHeader,
            Number(branch.slice(1))
          ),

          withShifts
            ? tnDriveApi.staffSchedule(authHeader)
            : null,
        ]);

        if (!live) return;

        if (
          !Array.isArray(rows) ||
          (withShifts && !Array.isArray(shifts))
        ) {
          throw new Error(
            "Dữ liệu lịch không hợp lệ"
          );
        }

        const mine = shifts?.map((s) => ({
          id: "SHIFT-" + s.id,
          personId: staff,
          attendance: s.attendance,
          branchId: "b" + s.branchId,
          start: new Date(s.startAt).toISOString(),
          end: new Date(s.endAt).toISOString(),
        }));

        store.current.mutate((prev) => {
          const next = mergeStaffApiBookings(
            prev,
            rows,
            staff,
            branch
          );

          if (!mine) return next;

          return {
            ...next,
            shifts: [
              ...mine,
              ...next.shifts.filter(
                (s) => s.personId !== staff
              ),
            ],
          };
        });

        setLoaded(viewer);
        warned = false;

      } catch {
        if (!live) return;

        setLoaded("");

        if (!warned) {
          store.current.toast(
            "Chưa tải được lịch. Hệ thống sẽ thử lại.",
            "bad"
          );

          warned = true;
        }
      } finally {
        pending = false;
      }
    }

    // Tải dữ liệu khi vào trang
    void refresh();

    // Tự động cập nhật sau mỗi 15 giây
    const timer = window.setInterval(
      refresh,
      15000
    );

    // Cập nhật khi quay lại cửa sổ
    window.addEventListener("focus", refresh);

    document.addEventListener(
      "visibilitychange",
      refresh
    );

    return () => {
      live = false;

      window.clearInterval(timer);

      window.removeEventListener(
        "focus",
        refresh
      );

      document.removeEventListener(
        "visibilitychange",
        refresh
      );
    };
  }, [
    paused,
    withShifts,
    authHeader,
    staff,
    branch,
    viewer,
  ]);

  return (
    !!authHeader &&
    !!staff &&
    loaded === viewer
  );
}