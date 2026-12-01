"use client";
import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useStore } from "../shared/Store";
import { VehicleCard, Heading, Panel, Notice, Empty } from "../shared/UI";
import { futureHours } from "../shared/time";
import { available, days, validRange } from "@/lib/rules";
import { tnDriveApi } from "@/lib/api";

const toLocalIso = (val: string) => (val.length === 16 ? `${val}:00` : val);

export function SearchCars() {
  const { db, mutate, toast } = useStore(),
    router = useRouter();
  const [branch, setBranch] = useState("b1"),
    [start, setStart] = useState(futureHours(24)),
    [end, setEnd] = useState(futureHours(72)),
    [brand, setBrand] = useState(""),
    [category, setCategory] = useState(""),
    [maxPrice, setMaxPrice] = useState(""),
    [realIds, setRealIds] = useState<string[]>([]),
    [loadedApi, setLoadedApi] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("branch")) setBranch(params.get("branch")!);
    if (params.get("start")) setStart(params.get("start")!);
    if (params.get("end")) setEnd(params.get("end")!);
  }, []);

  useEffect(() => {
    if (!validRange(start, end)) return;
    const numericBranch = Number(String(branch).replace(/\D/g, "")) || 1;
    tnDriveApi
      .availableVehicles(numericBranch, toLocalIso(start), toLocalIso(end))
      .then((apiCars) => {
        if (!Array.isArray(apiCars)) return;
        const ids = apiCars.map((c: any) => `v${c.id}`);
        setLoadedApi(true);
        setRealIds(ids);

        if (apiCars.length === 0) return;
        mutate((prev) => {
          const fallback = prev.vehicles[0];
          if (!fallback) return prev;
          const mapped = apiCars.map((c: any) => {
            const feId = `v${c.id}`;
            const old = prev.vehicles.find((x) => x.id === feId) || fallback;
            return {
              ...old,
              id: feId,
              name: c.model || c.name || old.name,
              plate: c.plate || old.plate,
              seats: Number(c.seats || old.seats),
              pricePerDay: Number(c.pricePerDay ?? old.pricePerDay),
              branchId: c.branchId ? `b${c.branchId}` : branch,
              status: old.status,
            };
          });
          const others = prev.vehicles.filter((v) => !mapped.some((m) => m.id === v.id));
          return { ...prev, vehicles: [...mapped, ...others] };
        });
      })
      .catch(() => {});
  }, [branch, start, end]);

  const okay = validRange(start, end);
  const pool = loadedApi ? db.vehicles.filter((v) => realIds.includes(v.id)) : db.vehicles;
  const cars = pool.filter(
    (v) =>
      v.branchId === branch &&
      (!brand || v.brand === brand) &&
      (!category || v.category === category) &&
      (!maxPrice || v.pricePerDay <= Number(maxPrice)) &&
      okay &&
      (loadedApi || available(db, v, new Date(start).toISOString(), new Date(end).toISOString()))
  );

  function find(e: FormEvent) {
    e.preventDefault();
    if (!validRange(start, end)) {
      toast("Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận.", "bad");
      return;
    }
  }

  function pick(id: string) {
    router.push(
      `/customer/chi-tiet-xe?xe=${id}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
    );
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow="DANH SÁCH XE KHẢ DỤNG"
        title="Tìm xe trống theo lịch"
        desc="Hệ thống loại trừ xe trùng lịch, đang bảo trì và đang chờ vệ sinh."
      />
      <div className="search-layout">
        <Panel title="Tìm kiếm & bộ lọc">
          <form onSubmit={find} className="filter-form">
            <label className="field">
              Chi nhánh nhận xe
              <select value={branch} onChange={(e) => setBranch(e.target.value)}>
                {db.branches
                  .filter((b) => b.active)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              Ngày giờ nhận
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
            </label>
            <label className="field">
              Ngày giờ trả
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
            </label>
            <label className="field">
              Loại xe
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Tất cả</option>
                {Array.from(new Set(pool.map((v) => v.category))).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Hãng xe
              <select value={brand} onChange={(e) => setBrand(e.target.value)}>
                <option value="">Tất cả</option>
                {Array.from(new Set(pool.map((v) => v.brand))).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Giá tối đa/ngày
              <select value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
                <option value="">Không giới hạn</option>
                <option value="800000">800.000 ₫</option>
                <option value="1000000">1.000.000 ₫</option>
                <option value="1400000">1.400.000 ₫</option>
              </select>
            </label>
            <button className="btn btn-full" type="submit">
              <Search size={17} />
              Kiểm tra xe trống
            </button>
          </form>
          <Notice>Danh sách xe trống được đồng bộ trực tiếp từ MySQL theo chi nhánh và khung giờ đã chọn.</Notice>
        </Panel>
        <div>
          <div className="result-line">
            <b>{okay ? `${cars.length} xe phù hợp` : "Chọn lại khoảng thời gian"}</b>
            <span>
              {db.branches.find((b) => b.id === branch)?.name} · {days(start, end)} ngày thuê
            </span>
          </div>
          {cars.length ? (
            <div className="car-grid compact">
              {cars.map((v) => (
                <VehicleCard key={v.id} vehicle={v} onPick={pick} />
              ))}
            </div>
          ) : (
            <Empty title="Chưa có xe trống" desc="Thử thay đổi thời gian, bộ lọc hoặc chi nhánh khác." />
          )}
        </div>
      </div>
    </div>
  );
}