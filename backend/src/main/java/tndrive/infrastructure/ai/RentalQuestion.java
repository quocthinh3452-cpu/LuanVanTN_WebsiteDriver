package tndrive.infrastructure.ai;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

/** Chuẩn hóa để tra cứu. Câu gốc vẫn được giữ khi gọi Gemini. */
final class RentalQuestion {
    private static final Pattern PRICE = Pattern.compile(
            "\\b([1-9][0-9]{0,8}) *(?:trieu|tr|cu)([0-9]{1,3})?\\b|\\b([1-9][0-9]{0,5}) *(?:k|nghin|ngan)\\b|\\b([1-9][0-9]{4,8}) *(?:d|vnd|dong)?\\b");
    private static final Pattern SEATS = Pattern.compile("\\b([1-9][0-9]?) (cho|nguoi|khach|thanh vien)\\b");
    private static final Pattern DAYS = Pattern.compile("\\b([1-9][0-9]?) ngay\\b");
    private static final Pattern ORDER = Pattern.compile("\\b(?:don(?: xe| thue| dat xe| hang)?|booking) *(?:so |ma |o)?([0-9]{1,10})\\b");
    private static final Pattern CODE = Pattern.compile("\\b(?:tn[a-z0-9_-]{2,29}|(?=[a-z0-9_-]*[0-9])[a-z]{2,}[a-z0-9_-]{2,29})\\b");
    private static final Set<String> STOP = Set.of("cho","minh","toi","em","anh","chi","voi","ad","xin","hoi","khong","co","la",
            "nao","vay","nha","nhe","a","gi","o","tai","day","do","can","dang","duoc","ve","cac","va","thi","de","ban","muon",
            "hay","thue","xe","tn","drive","mot","bao","nhieu","con","nhung","khach","sao","nhu","the","bi","ben","nay");
    static final List<String> VEHICLES = List.of(
            "toyota","mazda","honda","hyundai","kia","mitsubishi","vinfast","ford","xpander","vios","accent",
            "carnival","fortuner","veloz","camry","cx5","vf3","vf5","vf6","vf7","vf8","vf9","suv","mpv","sedan",
            "innova","city","everest","santafe","cerato","pajero","sedona","outlander","kona","corolla","ertiga",
            "soluto","civic","crv","cx3","cx8");
    final String text;
    final String code;
    final int seats, days;
    final boolean people;
    final long budget;
    final Long orderId;
    final boolean promo, fees, deposit, cancel, documents, status, order, branch, fleet, personal, advanced;
    final boolean timing, driver, services, contract, handover, account, booking, review;

    static String normalize(String input) {
        String s = Normalizer.normalize(input.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replace('đ','d')
                .replaceAll("(?<=\\d)[.,](?=\\d{3}(?:\\D|$))","")
                .replaceAll("\\b(\\d+)[.,](\\d{1,2})\\s*(?:trieu|tr|cu)\\b", "$1 trieu$2")
                .replaceAll("[^a-z0-9]+"," ").trim();
        return s.replaceAll("\\b(ko|kh|khongg|hok|k0)\\b(?! (?:dong|vnd))","khong")
                .replaceAll("(?<![0-9] )\\bk\\b","khong")
                .replaceAll("\\b(bn|bnh|bao nhieu tien)\\b","bao nhieu")
                .replaceAll("\\b(makhuyenmai|khuyenmai|khuyen mai|khuyen ma|khuyen mi)\\b","khuyen mai")
                .replaceAll("\\b(magiamgia|magiam|giamgia)\\b","ma giam gia")
                .replaceAll("\\b(ma km|makm|ctkm|ct km|chuong trinh km|km gi|km hom nay)\\b","khuyen mai")
                .replaceAll("\\b(uudai|mauudai)\\b","uu dai")
                .replaceAll("\\b(oto|xehoi)\\b","o to")
                .replaceAll("\\bbay cho\\b","7 cho").replaceAll("\\bnam cho\\b","5 cho")
                .replaceAll("\\b(\\d{1,2}) *(?:c|cho|cho ngoi)\\b","$1 cho")
                .replaceAll("\\b(\\d{1,2}) (va|voi|hay|hoac|vs) (\\d{1,2}) cho\\b","$1 cho $2 $3 cho")
                .replaceAll("\\b(\\d{1,2})(ngay|nguoi|khach)\\b","$1 $2")
                .replaceAll("\\b(\\d{1,2})n\\b","$1 nguoi")
                .replaceAll("\\bq *([0-9]{1,2})\\b","quan $1")
                .replaceAll("\\bsanta fe\\b","santafe").replaceAll("\\bcr v\\b","crv")
                .replaceAll("\\b(cx|vf) *([0-9])\\b","$1$2");
    }

    static boolean matchesAny(String s,String... words) {
        String padded = " " + s + " ";
        for (String w : words) if (padded.contains(" " + w + " ")) return true;
        return false;
    }
    boolean has(String... words) { return matchesAny(text,words); }

    RentalQuestion(String raw) {
        text = normalize(raw);
        var orderMatch=ORDER.matcher(text);
        orderId=orderMatch.find()? Long.parseLong(orderMatch.group(1)):null;
        var codeMatch=CODE.matcher(raw.toLowerCase(Locale.ROOT));
        String candidate="";
        while(codeMatch.find()) {
            String token=codeMatch.group();
            if(!token.equals("tndrive") && !token.matches("(?:vf|cx|cccd|gplx|q|mpv|mazda|km|i|don|o)\\d+|cx-\\d+|[0-9]+.*")) {
                candidate=token.toUpperCase(Locale.ROOT); break;
            }
        }
        code=candidate;
        var seat=SEATS.matcher(text);
        int qty=seat.find()?Integer.parseInt(seat.group(1)):0;
        people=qty>0 && !seat.group(2).equals("cho");
        seats=qty>0 && seat.find()?0:qty;
        var duration=DAYS.matcher(text);
        days=duration.find()? Integer.parseInt(duration.group(1)):0;
        var price=PRICE.matcher(text);
        budget=!price.find()?0:price.group(1)!=null?
                Long.parseLong(price.group(1))*1_000_000L + (price.group(2)==null?0:Integer.parseInt((price.group(2)+"000000").substring(0,6))):
                price.group(3)!=null?Long.parseLong(price.group(3))*1000:Long.parseLong(price.group(4));

        boolean discount=has("khuyen mai","km nao","co km khong","co giam","giam khong","giam gi","uu dai","co km gi","giam dc","giam nhieu","co giam khong","khuyen mai khong",
                "voucher","vouche","voucer","vourcher","coupon","discount","promo","sale","deal","chiet khau",
                "ma giam","giam gia","giam tien","giam duoc","duoc giam","code giam","ma khuyen","giam bao nhieu",
                "giam them","giam phi","giam cho","bot tien","bot gia","co chuong trinh gi","giam nao","goi uu dai","tiet kiem tien","co duoc giam");
        boolean otherCode=has("otp","mat khau","xac thuc","ma don","ma xe","ma khach","ma xac nhan","ma hop dong");
        promo=discount || text.equals("km") || (!otherCode && (has("xin ma","xin code","co ma nao","code nao","ma nao","ma dung","ma con han","co ma khong","ma gi","ap ma","nhap ma","su dung ma","lay ma","san ma","san deal")
                || (!code.isEmpty() && ((code.startsWith("TN") && text.equals(normalize(code)))
                || has("ma","code","giam","con han","ap dung","dung duoc")))));
        fees=has("phu phi","tien phat","gioi han so cay","vuot so cay","chay qua km","vuot qua km","phi them","den tien","qua han tra xe","phat sinh","phi phat","boi thuong","den bu","hu hong","tray xuoc","tray xe","xuoc xe","ve sinh",
                "vuot km","vuot cay","gioi han km","dinh muc","bao nhieu km","bao nhieu cay","so km","tra tre","tre gio","qua gio",
                "tra muon","tra som","tra xe tre","tra xe som","tra xe muon","phat tre","phi tre","phu thu","tinh them","gioi han quang duong");
        cancel=has("huy don","huy xe","huy chuyen","huy lich","huy dat","huy coc","mat coc","doi lich","doi ngay","doi gio","doi chuyen","huy thue","huy booking","hoan coc","lay lai coc","khong thue nua");
        deposit=has("coc","thanh toan","giu cho","giu xe","tra truoc","chuyen khoan","vnpay","momo","tra tien","tien mat","tra sau","tam ung") || (!fees && has("hoan tien"));
        boolean identity=has("kyc","ho so","kyc cua toi","xac minh","dinh danh","xac thuc","duyet chua","duyet toi dau","duyet roi chua","duyet ho so","duoc duyet","giay to cua toi");
        boolean question=has("thu tuc","cach","huong dan","can gi","can nhung gi","la gi","nhu the nao","yeu cau","can chuan bi","chuan bi gi");
        boolean mine=has("cua toi","cua minh","cua em","cua tui","ho so tui","minh da","toi da","cua anh","don minh","don toi","don em");
        status=identity && (has("trang thai","duyet chua","da duyet","chua duyet","bi tu choi","kiem tra","tra cuu","den dau")
                || (mine && !question) || text.equals("ho so cua toi"));
        order=orderId!=null || has("don cua toi","don cua tui","don tui","don cua minh","don cua em","don toi","don minh","don em","don gan nhat","don moi nhat",
                "lich su","da dat","don da dat","trang thai don","kiem tra don","tra cuu don","lich cua toi","da thue","da coc","don nao")
                || (has("don thue","don dat","don hang","booking") && !cancel && (!question || mine));
        personal=status || order || (mine && has("hop dong","hoa don","chung tu","hoan tien","tai khoan","ma rieng","uu dai","don","ho so"));
        documents=identity || has("giay to","thu tuc","can mang","gplx","cccd","cmnd","bang lai","bang b","bang c","giay phep","can cuoc",
                "dieu kien","chuan bi gi","thue can gi","thue xe can gi","can nhung gi","bang lai xe","bao nhieu tuoi","du tuoi","khong co bang");
        branch=has("chi nhanh","dia chi","lien he","so dien thoai","hotline","sdt","mo cua","dong cua","may gio mo","gio lam viec",
                "gio hoat dong","o dau","cho nao","dia diem","gan toi","gan day","cua hang","co so","go vap","binh tan","quan 8","goi so nao");
        timing=has("dat truoc","truoc bao lau","thue toi thieu","toi thieu may gio","it nhat may gio","toi thieu bao lau","dat som","dat gap","ngay hom nay","thue hom nay","thue ngay","trong ngay","trong bao lau","thue 1 gio","dat xe hom nay","nhan xe hom nay","dat truoc may tieng","hom nay dat","thue xe hom nay",
                "dat hom nay","lay ngay","thue theo gio","thue vai gio","thue nua ngay","thue bao lau","dat trong ngay","thue trong ngay");
        driver=has("tai xe","nguoi lai","co lai","thue lai","lai xe rieng","tien lai xe","tu lai","co bac tai","bac tai","co nguoi cho");
        services=text.equals("dich vu") || has("dich vu them","dich vu di kem","dich vu bo sung","tien ich them","dich vu nao","cac dich vu","ghe tre em","ghe em be","bao hiem","phu kien","di kem","tien ich","ghe cho be","ghe cho tre");
        contract=has("hoa don","hop dong","chung tu","bien lai","dieu khoan","xuat vat","xuat bill");
        handover=has("nhan xe","tra xe","giao xe","ban giao","lay xe","tra lai xe","kiem tra xe","check in","check out","checkin","checkout","giao tan noi");
        account=has("otp","ma xac nhan","tai khoan","mat khau","dang nhap","dang ky","tao nick","quen mk","doi mk");
        review=has("danh gia","cham sao","phan hoi","gop y","khieu nai","bao loi","su co","cuu ho","tai nan","hong xe","xe hong");
        booking=has("dat xe","dat cho","dat lich","dat don","dat thue","thue xe nhu the nao","cach thue","lam sao de thue","thue online","dat nhanh","quy trinh");
        fleet=qty>0 || has("bang gia","gia xe","gia thue","xe gi","loai xe","dong xe","hang xe","danh sach xe","xe nao","con xe","xe trong","xe san sang",
                "xe re","xe gia","re nhat","xe dep","gia re","tim xe","chon xe","xe 4","gia dinh","nhom nguoi","muon thue xe",
                "can thue xe","co xe khong","xe nao re","con mau nao","loai nao re","can xe","tim o to","thue o to","muon xe",
                "xe con trong","xe dang co","bao gia xe","xe tam","xe cho thue","cho thue xe","co nhung xe","xe ben minh","xe co san","xe hien co","xe hien tai","gia mot ngay","bao gia","thue bao nhieu","co o to","xe con khong")
                || VEHICLES.stream().anyMatch(this::has)
                || (budget>0 && has("duoi","tam","khoang","toi da","ngan sach","khong qua","do lai","moi ngay","thue","xe","tim","gia"))
                || (has("xe","o to","thue") && has("bao nhieu","bao tien","nhieu tien","gia","gia sao","gia nhieu","gia the nao","bao gia","con khong"));
        advanced=has("so sanh","tu van ky","chuyen sau","lich trinh","ca nhan hoa","phu hop","cho gia dinh","nen chon","nen thue","toi uu",
                "tot nhat","goi y cho","chi phi chuyen","lap ke hoach","di du lich","di da lat","di vung tau","cho rieng","danh rieng","rieng cho","lo trinh",
                "da thanh toan","tra cuu ho","lich trong","con trong","con xe ngay","con xe hom","con xe vao","xe nao hop","xe nao phu hop","nen di xe gi","di phuot","dat giup","dat ho","huy giup","huy ho")
                || (personal && has("vi sao","tai sao","ly do")) || people || (has("tu van","goi y") && has("xe","thue","o to","chuyen di","gia dinh") && !promo && !documents)
                || (fleet && !promo && has("ngay mai","cuoi tuan","hom nay","ngay kia","ngay mot","ngay le"));
    }

    boolean inScope() {
        return promo || fees || deposit || cancel || documents || personal || branch || fleet || timing || driver || services ||
                contract || handover || account || review || booking || has("xe","o to","thue","tn drive","gia thue","lich trinh","tu van chuyen sau","di da lat","di vung tau",
                "chuyen di","di tinh","di xa","du lich","nhien lieu","xang","dau xe","do xang","sac pin","giao nhan","xe dien",
                "chinh sach","gia han","thu them","tra khac noi","qua han","hanh ly","so san","tu dong","so tu dong","xe may");
    }

    // So khớp FAQ theo các từ có nghĩa, tránh khớp chỉ do "cho mình hỏi thuê xe".
    private static Set<String> terms(String s) {
        var words = new HashSet<>(List.of(s.split(" ")));
        words.removeAll(STOP);
        return words;
    }

    String faq(List<GeminiChatService.GuestTopic> topics, boolean exactOnly) {
        var wanted=terms(text);
        double best=0.64;
        String answer=null;
        for (var entry:topics) {
            String normalized=normalize(entry.question());
            if (normalized.equals(text)) return entry.answer();
            if (exactOnly || wanted.size()<2) continue;
            var other=terms(normalized);
            int size=other.size();
            other.retainAll(wanted);
            if (other.size()<2) continue;
            double score=2.0*other.size()/(wanted.size()+size);
            if (score>best) {best=score;answer=entry.answer();}
            else if (score==best) answer=null;
        }
        return answer;
    }

    // Chỉ kế thừa tiêu chí tìm xe từ câu hỏi vừa rồi, không dùng lời bot làm dữ liệu.
    RentalQuestion followUp(List<GeminiChatService.ChatTurn> history) {
        if (history==null || personal || cancel || documents || fees || account || contract || handover || review || deposit || services || timing) return this;
        boolean location=has("go vap","quan 8","binh tan");
        boolean aboutCode=has("dung sao","dung the nao","dung nhu nao","con han","han dung","con ma khac",
                "con ma nao khac","ap dung sao","ap dung the nao","cach dung","xin cai khac","lay o dau","con cai nao","con luot");
        if (!(location || aboutCode || budget>0 || days>0 || seats>0 || has("loai khac","re hon","con mau nao","con mau khac","xe khac","thi sao","con ma nao khac"))) return this;
        for (int i=history.size()-1; i>=Math.max(0,history.size()-6); i--) {
            var h=history.get(i);
            if (h==null || !"user".equals(h.role()) || h.text()==null || h.text().length()>500) continue;
            var prev=new RentalQuestion(h.text());
            if (prev.personal || (!prev.fleet && !prev.promo && !prev.branch)) return this;
            String extra="";
            if (!location) for (String place:List.of("binh tan","go vap","quan 8"))
                if (prev.has(place)) extra+=" "+place;
            if ((location || aboutCode || has("thi sao")) && !fleet && !promo && prev.promo && !has("dia chi","hotline","sdt")) {
                extra+=" ma giam gia";
                if (!has("khac","con cai nao","con ma nao khac") && code.isEmpty()) extra+=" "+prev.code;
            }
            if (!promo && prev.fleet && !(prev.promo && (location || aboutCode) && !fleet) && !has("dia chi","hotline","gio mo cua","sdt")) {
                extra+=" tim xe";
                if (seats==0 && prev.seats>0) extra+=" "+prev.seats+(prev.people?" nguoi":" cho");
                if (budget==0 && prev.budget>0) extra+=" "+(prev.has("duoi")?"duoi ":"toi da ")+prev.budget+" dong";
                if (days==0 && prev.days>0) extra+=" "+prev.days+" ngay";
            }
            return extra.isEmpty()?this:new RentalQuestion(text+extra);
        }
        return this;
    }
}
