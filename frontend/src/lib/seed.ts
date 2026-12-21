import type { Database, Person, Vehicle, Booking } from "./types";
export const plusHours = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
export const plusDays = (days: number, hour = 9) => {
    const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.toISOString();
};
const image = [
    "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=1100&q=85",
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1100&q=85",
    "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1100&q=85",
    "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=1100&q=85",
    "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=1100&q=85",
    "https://images.unsplash.com/photo-1507136566006-cfc505b114fc?w=1100&q=85",
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1100&q=85"
];
export function seed(): Database {
    const people: Person[] = [
        { id: "c1", name: "Nguyễn Minh Anh", phone: "0901234567", password: "123456", role: "customer", branchId: "b1", active: true, licenseClass: "B", createdAt: plusDays(-80) },
        { id: "c2", name: "Trần Quốc Khang", phone: "0901234000", password: "123456", role: "customer", branchId: "b1", active: true, licenseClass: "B", createdAt: plusDays(-50) },
        { id: "s1", name: "Phạm Hoàng Nam", phone: "0902222222", password: "123456", role: "staff", branchId: "b1", active: true, licenseClass: "B", createdAt: plusDays(-90) },
        { id: "s2", name: "Lê Thị Thanh", phone: "0902222223", password: "123456", role: "staff", branchId: "b1", active: true, licenseClass: "B", createdAt: plusDays(-90) },
        { id: "m1", name: "Trần Thu Hà", phone: "0903333333", password: "123456", role: "manager", branchId: "b1", active: true, createdAt: plusDays(-100) },
        { id: "m2", name: "Đặng Quốc Huy", phone: "0903333334", password: "123456", role: "manager", branchId: "b2", active: true, createdAt: plusDays(-100) },
        { id: "a1", name: "Võ Minh Tâm", phone: "0904444444", password: "123456", role: "admin", branchId: "b1", active: true, createdAt: plusDays(-100) }
    ];
    const vehicles: Vehicle[] = [
        { id: "v1", plate: "59A-123.45", brand: "Toyota", name: "Toyota Vios", category: "Sedan", seats: 5, pricePerDay: 680000, branchId: "b1", status: "ready", km: 22340, fuel: 80, image: image[0] },
        { id: "v2", plate: "51G-234.56", brand: "Mazda", name: "Mazda CX-5", category: "SUV", seats: 5, pricePerDay: 1090000, branchId: "b1", status: "ready", km: 17200, fuel: 90, image: image[1] },
        { id: "v3", plate: "51F-345.67", brand: "Honda", name: "Honda City", category: "Sedan", seats: 5, pricePerDay: 720000, branchId: "b1", status: "rented", km: 24000, fuel: 70, image: image[2] },
        { id: "v4", plate: "60A-456.78", brand: "Toyota", name: "Toyota Fortuner", category: "SUV", seats: 7, pricePerDay: 1350000, branchId: "b2", status: "ready", km: 12000, fuel: 75, image: image[3] },
        { id: "v5", plate: "51H-567.89", brand: "Kia", name: "Kia Carnival", category: "MPV", seats: 7, pricePerDay: 1590000, branchId: "b1", status: "cleaning", km: 31500, fuel: 45, image: image[4] },
        { id: "v6", plate: "51D-678.90", brand: "Hyundai", name: "Hyundai Accent", category: "Sedan", seats: 5, pricePerDay: 650000, branchId: "b2", status: "maintenance", km: 44800, fuel: 60, image: image[5] },
        { id: "v7", plate: "59G-789.12", brand: "Mitsubishi", name: "Mitsubishi Xpander", category: "MPV", seats: 7, pricePerDay: 980000, branchId: "b1", status: "ready", km: 8000, fuel: 90, image: image[6] },
        { id: "v8", plate: "51K-896.56", brand: "Toyota", name: "Toyota Veloz", category: "MPV", seats: 7, pricePerDay: 980000, branchId: "b2", status: "ready", km: 11000, fuel: 95, image: image[0] }
    ];
    const mk = (id: string, vehicleId: string, status: Booking["status"], start: string, end: string, personId = "c1"): Booking => {
        const car = vehicles.find(v => v.id === vehicleId)!; const duration = Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86400000));
        const total = car.pricePerDay * duration;
        const p = people.find(x => x.id === personId)!;
        return { id, vehicleId, personId, name: p.name, phone: p.phone, start, end, service: "self", addons: [], voucher: "", base: total, addonTotal: 0, discount: 0, total, deposit: Math.round(total * .3), balance: Math.round(total * .7), createdAt: plusDays(-3), expiresAt: plusHours(1), status };
    };
    const b1 = mk("TN-1001", "v1", "deposited", plusDays(2), plusDays(4));
    const b2 = mk("TN-1002", "v2", "kyc-approved", plusDays(1), plusDays(3), "c2");
    const b3 = mk("TN-1003", "v3", "rented", plusDays(-1), plusDays(1));
    b3.checkin = { km: 24000, fuel: 70, photo: "anh-xe-giao.jpg", collected: b3.balance, otp: "123456", at: plusDays(-1) };
    const b4 = mk("TN-1004", "v4", "completed", plusDays(-14), plusDays(-11));
    b4.checkin = { km: 11750, fuel: 85, photo: "anh-giao.jpg", collected: b4.balance, otp: "123456", at: plusDays(-14) };
    b4.checkout = { km: 12000, fuel: 75, photo: "anh-tra.jpg", at: plusDays(-11), extraFee: 0, refund: 0, settled: true };
    const b5 = mk("TN-1005", "v5", "completed", plusDays(-6), plusDays(-4));
    b5.checkin = { km: 31200, fuel: 80, photo: "anh-giao.jpg", collected: b5.balance, otp: "123456", at: plusDays(-6) };
    b5.checkout = { km: 31500, fuel: 45, photo: "anh-tra.jpg", at: plusDays(-4), extraFee: 100000, refund: 0, settled: true };
    const b6 = mk("TN-1006", "v7", "holding", plusDays(5), plusDays(7), "c2");
    b6.createdAt = new Date().toISOString(); b6.expiresAt = plusHours(1 / 6);
    return {
        branches: [
            { id: "b1", name: "TN DRIVE Bình Tân", address: "Bình Tân, TP. Hồ Chí Minh", phone: "02811112222", hours: "07:00–21:00", mapsUrl: "https://maps.google.com/?q=Binh+Tan+Ho+Chi+Minh", managerId: "m1", active: true },
            { id: "b2", name: "TN DRIVE Gò Vấp", address: "Gò Vấp, TP. Hồ Chí Minh", phone: "02833334444", hours: "07:00–21:00", mapsUrl: "https://maps.google.com/?q=Go+Vap+Ho+Chi+Minh", managerId: "m2", active: true },
            { id: "b3", name: "TN DRIVE Quận 8", address: "Quận 8, TP. Hồ Chí Minh", phone: "02855556666", hours: "08:00–20:00", mapsUrl: "https://maps.google.com/?q=Quan+8+Ho+Chi+Minh", managerId: "m1", active: true }
        ],
        vehicles, people,
        kycs: [
            { id: "k1", personId: "c1", phone: "0901234567", ccidMasked: "********9123", licenseMasked: "******4512", licenseClass: "B", expiresAt: plusDays(1000), ccidPhoto: "cccd-demo.jpg", licensePhoto: "gplx-demo.jpg", status: "pending" },
            { id: "k2", personId: "c2", phone: "0901234000", ccidMasked: "********8888", licenseMasked: "******1001", licenseClass: "B", expiresAt: plusDays(850), ccidPhoto: "cccd-demo-2.png", licensePhoto: "gplx-demo-2.png", status: "approved" }
        ],
        bookings: [b1, b2, b3, b4, b5, b6],
        vouchers: [
            { id: "z1", code: "TNDWELCOME", scope: "global", branchId: "", type: "percent", value: 10, minSpend: 1000000, quota: 100, used: 12, start: plusDays(-15), end: plusDays(90), active: true },
            { id: "z2", code: "BINTAN50", scope: "branch", branchId: "b1", type: "fixed", value: 50000, minSpend: 600000, quota: 50, used: 8, start: plusDays(-5), end: plusDays(60), active: true }
        ],
        shifts: [
            { id: "sh1", personId: "s1", branchId: "b1", start: plusDays(0, 7), end: plusDays(0, 17) },
            { id: "sh2", personId: "s2", branchId: "b1", start: plusDays(0, 8), end: plusDays(0, 18) },
            { id: "sh3", personId: "s1", branchId: "b1", start: plusDays(1, 7), end: plusDays(1, 17) },
            { id: "sh4", personId: "s2", branchId: "b1", start: plusDays(1, 8), end: plusDays(1, 18) }
        ],
        tasks: [{ id: "t1", bookingId: "TN-1002", staffId: "s1", branchId: "b1", status: "assigned" }, { id: "t2", bookingId: "TN-1003", staffId: "s1", branchId: "b1", status: "assigned" }],
        maintenance: [{ id: "mt1", vehicleId: "v6", start: plusDays(-1), end: plusDays(4), description: "Bảo dưỡng định kỳ", cost: 1400000, status: "planned" }],
        fees: [
            { id: "fr1", branchId: "b1", kind: "late", name: "Phí trả xe trễ / giờ", amount: 100000, active: true },
            { id: "fr2", branchId: "b1", kind: "km", name: "Phí vượt km / km", amount: 4000, active: true },
            { id: "fr3", branchId: "b1", kind: "damage", name: "Mức đền bù hư hỏng", amount: 500000, active: true }
        ],
        reviews: [],
        blacklist: [],
        categories: [
            { id: "ca1", group: "Hãng xe", name: "Toyota", active: true },
            { id: "ca2", group: "Hãng xe", name: "Mazda", active: true },
            { id: "ca3", group: "Loại xe", name: "Sedan", active: true },
            { id: "ca4", group: "Loại xe", name: "SUV", active: true },
            { id: "ca5", group: "Dịch vụ", name: "Ghế trẻ em", active: true },
            { id: "ca6", group: "Dịch vụ", name: "Bảo hiểm bổ sung", active: true }
        ],
        settings: { holdMinutes: 10, cleaningBufferMinutes: 60, kmPerDay: 250, refundEarlyHours: 3, earlyRefundPerHour: 50000 },
        ai: { model: "gemini-demo", prompt: "Chỉ tư vấn dịch vụ thuê xe, khuyến khích khách hàng chọn xe phù hợp và tuân thủ chính sách TN DRIVE.", enabled: true },
        banner: { heading: "Thuê xe dễ dàng. Chủ động hành trình.", subtitle: "Tìm xe phù hợp, giữ chỗ nhanh và trải nghiệm dịch vụ thuê xe rõ ràng cùng TN DRIVE.", image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1500&q=85", enabled: true }
    };
}
