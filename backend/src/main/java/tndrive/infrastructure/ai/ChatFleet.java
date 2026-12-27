package tndrive.infrastructure.ai;

import java.time.*;
import java.time.format.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.function.Supplier;
import tndrive.domain.*;
import static tndrive.infrastructure.ai.RentalQuestion.*;
import tndrive.infrastructure.ai.GeminiChatService.ChatTurn;

/** Chat chỉ đọc danh mục. Kiểm tra lịch qua cùng nghiệp vụ với trang Tìm xe. */
final class ChatFleet {
    interface Search { List<Vehicle> find(long branch, RentalPeriod period, boolean driver); }
    private final Supplier<List<Branch>> branches;
    private final Supplier<List<CatalogVehicle>> cars;
    private final Search search;
    ChatFleet(Supplier<List<Branch>> branches, Supplier<List<CatalogVehicle>> cars, Search search) {
        this.branches=branches;
        this.cars=cars;
        this.search=search;
    }

    static String outside(RentalQuestion q) {
        if (q.has("mioto","mi oto","chungxe","chung xe","sigo","kayak","avis","hertz","grab",
                "cong ty khac","ben khac","don vi cho thue khac","app khac","dich vu khac ngoai tn drive","doi thu","don vi khac","hang khac cho thue","nha xe khac")
                || q.text.matches(".*\\bcong ty (?!tn drive\\b|minh\\b|ban\\b|co\\b|cho\\b|o\\b|dang\\b|nay\\b)[a-z0-9]+.*"))
            return "Mình chỉ có thông tin của TN DRIVE nên chưa thể báo giá hoặc xác nhận dịch vụ bên khác. Bạn cần xe mấy chỗ tại TN DRIVE?";
        if (q.has("xe may","xe gan may","xe 2 banh","xe hai banh","xe dap dien","xe ba banh","xe om","xe khach lien tinh","xe du lich 45 cho","xe dau keo","xe cuu thuong","tau hoa","cano","xe tay ga","xe dap","mo to","xe tai","xe container",
                "xe buyt","may bay","tau thuyen","xe khach","xe ba gac","xe dien hai banh"))
            return "Mình chỉ tra cứu ô tô trong danh mục cho thuê TN DRIVE. Bạn muốn tìm ô tô mấy chỗ?";
        return null;
    }

    private static final Pattern TIME=Pattern.compile(
        "(?<!\\d)(\\d{1,2}/\\d{1,2}/\\d{4}|\\d{4}-\\d{2}-\\d{2})[ Tt]+(\\d{1,2})[:hH](\\d{2})(?!\\d)");
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("d/M/uuuu").withResolverStyle(ResolverStyle.STRICT);
    private static final DateTimeFormatter DISPLAY=DateTimeFormatter.ofPattern("dd/MM/uuuu HH:mm");
    private static final String HELP="Để kiểm tra lịch, gửi tên chi nhánh và đủ hai mốc theo giờ Việt Nam. Ví dụ: Bình Tân từ 26/12/2030 08:00 đến 27/12/2030 17:00. Bạn thay ngày giờ theo nhu cầu nhé.";
    private static final Pattern NAME=Pattern.compile(
        "\\b(?:cho thue|thue|dong xe|hang xe|co xe|tim xe|gia xe|con xe|co) (?:xe |o to )?([a-z][a-z0-9]{2,24})(?= (?:khong|ko|chua|tai|o|gia|bao nhieu|nao|con|tu|duoc|voi|ben|thi|nua)|$)");
    private static final Set<String> COMMON=Set.of(("khong con nao gia bao cho tai gia dinh chi nhanh ngay hom toi mai " +
        "sang chieu dem re hon khac the duoc diem dat giay thu tuc dich vu nhieu muon can thue giup minh ban " +
        "trong san hay tot phu hop tim tam duoi tren khoang tien coc xang dien dang ky tra nhu nao xe " +
        "gioi han tai lai nang ngan sach giam khuyen mai bien so hang loai dong mau gi tu van lich " +
        "binh vap quan go tai sao ben them chua vao ngay mai nay may ghe nao bat buoc cach cho uudai voucher")
        .lines().flatMap(s -> Arrays.stream(s.split(" "))).distinct().toArray(String[]::new));
    private static final List<String> EXTRA_BRANDS=List.of("lamborghini","ferrari","porsche","mercedes","audi","bmw","lexus",
            "bugatti","mclaren","rolls royce","bentley","tesla","maserati","land rover","range rover","byd","subaru","volvo");
    static String requested(RentalQuestion q) {
        for(String make:EXTRA_BRANDS) if(q.has(make)) return make;
        var match=NAME.matcher(q.text);
        while(match.find()) if(!COMMON.contains(match.group(1))) return match.group(1);
        return "";
    }
    private static boolean other(RentalQuestion q) {
        return q.has("xe khac","mau khac","mau nao khac","xe nao khac","doi xe","loai khac","re hon","con mau nao");
    }
    private static boolean wantsTime(RentalQuestion q) {
        return q.has("lich trong","kiem tra lich","trong lich","con trong","xe trong","ngay mai","cuoi tuan","hom nay","ngay kia");
    }
    private static String label(Branch b) {
        return normalize(b.name()).replaceFirst("^(tn drive |chi nhanh )+","");
    }
    private static String description(CatalogVehicle c) {
        return normalize(c.brand()+" "+c.name()+" "+c.category());
    }
    private static Set<String> tags(RentalQuestion q,List<CatalogVehicle> all) {
        Set<String> result=new LinkedHashSet<>();
        for(String t:VEHICLES) if(q.has(t)) result.add(t);
        for(var c:all) for(String field:List.of(c.name(),c.brand(),c.category())) {
            String t=normalize(field);
            if(!t.isBlank() && q.has(t)) result.add(t);
        }
        return result;
    }
    private static boolean locationOnly(String text,List<Branch> places) {
        return places.stream().anyMatch(b -> text.matches("(?:(?:o|tai) )?(?:chi nhanh )?"+Pattern.quote(label(b))+"(?: thi sao)?"));
    }

    // Trả null để chuyển câu hỏi khác cho bộ xử lý hiện có.
    String answer(String message, List<ChatTurn> history) {
        var times=TIME.matcher(message);
        String clean=times.replaceAll(" ");
        var current=new RentalQuestion(clean);
        boolean dates=!clean.equals(message) || message.matches("(?s).*\\d{1,2}/\\d{1,2}.*");
        if(current.personal || current.promo || current.documents || current.fees || current.deposit ||
           current.has("dia chi","lien he","hotline","so dien thoai","gio mo cua","sdt","o dau")) return null;
        boolean alt=other(current);
        boolean follow=alt || current.branch || dates || current.budget>0 || current.seats>0 || wantsTime(current);
        if(!follow && !current.fleet && requested(current).isEmpty() && !current.has("thue","xe","o to")) return null;
        var places=branches.get();
        boolean onlyPlace=locationOnly(current.text,places);
        var turns=history==null ? List.<ChatTurn>of() : history.subList(Math.max(0,history.size()-6),history.size());
        String prior="", previousDates="", priorLocation="";
        var excluded=new HashSet<String>();
        for(int i=turns.size()-1; i>=0 && follow; i--) {
            var turn=turns.get(i);
            if(turn==null || turn.text()==null || turn.text().length()>1500) continue;
            if(!"user".equals(turn.role()) || turn.text().length()>500) continue;
            String before=TIME.matcher(turn.text()).replaceAll(" ");
            String n=normalize(before);
            if(!before.equals(turn.text()) && previousDates.isBlank()) previousDates=turn.text();
            if(locationOnly(n,places)) { if(priorLocation.isBlank()) priorLocation=n; continue; }
            if(other(new RentalQuestion(n)) || n.isBlank()) continue;
            prior=before;
            break;
        }
        var prev=new RentalQuestion(prior);
        if(onlyPlace && prior.isBlank() && previousDates.isBlank()) return null;
        var all=cars.get();
        if(alt) {
            // Chỉ dùng lịch sử làm tiêu chí loại trừ, không lấy giá/độ sẵn sàng từ lời bot.
            for(var turn:turns) {
                if(turn==null || !"bot".equals(turn.role()) || turn.text()==null || turn.text().length()>1500) continue;
                String response=normalize(turn.text());
                for(var car:all) {
                    String model=normalize(car.name());
                    if(!model.isBlank() && matchesAny(response,model)) excluded.add(model);
                }
            }
        }
        Set<String> names=tags(current,all);
        String unknown=requested(current);
        boolean inherited=names.isEmpty() && unknown.isEmpty() && (onlyPlace || dates || alt || current.seats>0 || current.budget>0 || wantsTime(current));
        if(inherited && !alt && !prev.personal && !prev.promo && !prev.documents) {
            names.addAll(tags(prev,all));
            unknown=requested(prev);
        }
        String target=unknown;
        if(!target.isBlank() && all.stream().noneMatch(c -> matchesAny(description(c),target))) {
            names.clear();
        }
        if(names.isEmpty() && !unknown.isBlank()) {
            String at=places.stream().filter(b->current.has(label(b))).map(b->" tại "+b.name()).findFirst().orElse("");
            String display=Character.toUpperCase(unknown.charAt(0))+unknown.substring(1);
            return "Chưa tìm thấy “"+display+"” trong danh mục ô tô của TN DRIVE"+at+". Bạn có thể kiểm tra tên xe hoặc hỏi xe khác theo số chỗ và ngân sách.";
        }
        if(onlyPlace && names.isEmpty() && !prev.fleet && previousDates.isEmpty()) return null;
        if(!dates && !alt && names.isEmpty() && !wantsTime(current) && !(onlyPlace && (prev.fleet || !previousDates.isEmpty()))) return null;
        if(!dates && !alt && !onlyPlace && current.advanced && !wantsTime(current) && !names.isEmpty()
                && all.stream().anyMatch(c -> names.stream().allMatch(t -> matchesAny(description(c),t)))) return null;
        if(!dates && !alt && !onlyPlace && names.isEmpty() && !current.fleet && !current.has("xe","lich trong","kiem tra lich")) return null;
        var selected=places.stream().filter(b->current.has(label(b))).toList();
        if(selected.isEmpty() && follow) {
            var old=new RentalQuestion(priorLocation.isEmpty()?prior:priorLocation);
            selected=places.stream().filter(b->old.has(label(b))).toList();
        }
        // Giữ số chỗ và ngân sách khi khách bổ sung ngày giờ hoặc đổi mẫu.
        var q=current;
        if(inherited && !prior.isBlank() && !prev.personal && !prev.promo) {
            String extra="";
            if(current.seats==0 && prev.seats>0) extra+=" "+prev.seats+(prev.people?" nguoi":" cho");
            if(current.budget==0 && prev.budget>0) extra+=(prev.has("duoi")?" duoi ":" toi da ")+prev.budget+" dong";
            if(!extra.isBlank()) q=new RentalQuestion(clean+extra);
        }
        boolean driver=current.has("co tai xe","kem tai xe","co nguoi lai","co lai")
                || (inherited && !current.has("tu lai") && prev.has("co tai xe","kem tai xe","co nguoi lai","co lai"));
        boolean alternatives=names.size()>1 && current.has("hoac","hay","va","voi","vs","so sanh");
        var matching=all.stream().filter(c->alternatives ? names.stream().anyMatch(t->matchesAny(description(c),t))
                : names.stream().allMatch(t->matchesAny(description(c),t))).toList();
        if(!names.isEmpty() && matching.isEmpty()) return "Chưa tìm thấy hãng hoặc dòng xe này trong danh mục TN DRIVE. Bạn muốn xem xe khác không?";
        Set<String> allowed=new HashSet<>();
        String header="Xe đang sẵn sàng theo danh mục, chưa kiểm tra lịch thuê";
        boolean scheduled=dates || ((alt || onlyPlace) && !previousDates.isEmpty());
        if(!scheduled && (wantsTime(current) || (onlyPlace && wantsTime(prev)))) return HELP;
        if(scheduled) {
            var m=TIME.matcher(dates?message:previousDates);
            List<LocalDateTime> points=new ArrayList<>();
            try {
                while(m.find()) {
                    LocalDate d=LocalDate.parse(m.group(1),m.group(1).contains("/")?DATE:DateTimeFormatter.ISO_LOCAL_DATE);
                    points.add(d.atTime(Integer.parseInt(m.group(2)),Integer.parseInt(m.group(3))));
                }
                if(points.size()!=2 || selected.size()!=1) return HELP;
                var period=new RentalPeriod(points.get(0),points.get(1));
                var branch=selected.get(0);
                for(var v:search.find(branch.id(),period,driver)) allowed.add("v"+v.id());
                header="Xe trống tại "+branch.name()+" từ "+DISPLAY.format(period.start())+" đến "+DISPLAY.format(period.end())
                    +" (giờ Việt Nam, "+(driver?"có tài xế, chưa xác nhận tài xế":"tự lái")+")";
            } catch(DateTimeException ex) { return "Ngày hoặc giờ không hợp lệ. "+HELP; }
              catch(IllegalArgumentException ex) { return ex.getMessage(); }
        }
        Map<String,String> locations=new HashMap<>();
        for(var b:selected.isEmpty()?places:selected) locations.put("b"+b.id(),b.name());
        var out=new ArrayList<String>();
        var shown=new HashSet<String>();
        matching=new ArrayList<>(matching);
        matching.sort(Comparator.comparing(CatalogVehicle::pricePerDay));
        for(var c:matching) {
            if(!locations.containsKey(c.branchId()) || (scheduled?!allowed.contains(c.id()):!"ready".equals(c.status()))) continue;
            String model=normalize(c.name());
            if(alt && (excluded.contains(model) || (excluded.isEmpty() && prev.has(model)))) continue;
            if(q.seats>0 && (q.people?c.seats()<q.seats+(driver?1:0):c.seats()!=q.seats)) continue;
            long price=c.pricePerDay().longValue()+(driver?350000L:0L);
            if(q.budget>0 && (q.has("duoi")?price>=q.budget:price>q.budget)) continue;
            if(!shown.add(model)) continue;
            out.add("• "+c.name()+" · "+c.seats()+" chỗ · "+locations.get(c.branchId())+" · "+String.format(Locale.US,"%,d",price).replace(',','.')+" ₫/ngày");
            if(out.size()==5) break;
        }
        if(out.isEmpty()) return (alt?"Chưa có mẫu khác":"Chưa có xe")+(scheduled?" trống trong khung giờ này":" sẵn sàng")+" khớp tiêu chí. Bạn thử đổi chi nhánh hoặc thời gian nhé.";
        return header+":\n"+String.join("\n",out)+"\n"+(scheduled?"Kết quả tại lúc tra cứu, chưa giữ xe.":"Để kiểm tra lịch, gửi chi nhánh và giờ nhận – trả theo mẫu DD/MM/YYYY HH:mm.");
    }
}
