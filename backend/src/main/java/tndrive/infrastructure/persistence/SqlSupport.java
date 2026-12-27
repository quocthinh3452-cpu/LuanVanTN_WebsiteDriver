package tndrive.infrastructure.persistence;
import java.util.*;
import java.time.*;
import java.math.BigDecimal;
import org.springframework.jdbc.core.JdbcTemplate;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.type.TypeReference;
//file 	Các hàm dùng chung để đọc mã, thời gian, kiểm tra điều kiện và chạy SQL.
abstract class SqlSupport {
    final JdbcTemplate db; final ObjectMapper json;
    SqlSupport(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}
    List<Map<String,Object>> rows(String q,Object... args){return db.queryForList(q,args);}
    Map<String,Object> row(String q,Object... args){return db.queryForMap(q,args);}
    int count(String q,Object... args){return db.queryForObject(q,Integer.class,args);}
    void update(String q,Object... args){db.update(q,args);}
    static Map<String,Object> map(Object... vals){Map<String,Object> m=new LinkedHashMap<>();for(int i=0;i<vals.length;i+=2)m.put((String)vals[i],vals[i+1]);return m;}
    static String s(Map<String,Object> p,String k){return Objects.toString(p.get(k),"").trim();}
    static String req(Map<String,Object> p,String k,int max){String v=s(p,k);check(!v.isEmpty()&&v.length()<=max,"Thông tin không hợp lệ: "+k);return v;}
    static long n(Map<String,Object> p,String k){try{return new BigDecimal(s(p,k)).longValueExact();}catch(Exception e){throw new IllegalArgumentException("Số không hợp lệ: "+k);}}
    static long range(Map<String,Object> p,String k,long min,long max){long v=n(p,k);check(v>=min&&v<=max,"Giá trị ngoài giới hạn: "+k);return v;}
    static boolean b(Map<String,Object> p,String k){Object v=p.get(k);return Boolean.TRUE.equals(v)||"1".equals(String.valueOf(v))||"true".equalsIgnoreCase(String.valueOf(v));}
    static long id(Map<String,Object> p,String k){String v=s(p,k);check(v.matches("[A-Za-z]*[0-9]+"),"Mã không hợp lệ: "+k);return Long.parseLong(v.replaceFirst("^[A-Za-z]+",""));}
    static Long optionalId(Map<String,Object> p,String k){return s(p,k).isEmpty()?null:id(p,k);}
    static String key(String prefix,Object n){return n==null?"":prefix+n;}
    static void check(boolean ok,String msg){if(!ok)throw new IllegalArgumentException(msg);}
    static LocalDateTime date(Map<String,Object> p,String k){String v=time(p.get(k));try{return OffsetDateTime.parse(v).atZoneSameInstant(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDateTime();}catch(Exception e){try{return LocalDateTime.parse(v);}catch(Exception x){throw new IllegalArgumentException("Thời gian không hợp lệ: "+k);}}}
    static String time(Object v){return v==null?"":v.toString().replace(' ','T');}
    static String phone(Map<String,Object> p){String v=req(p,"phone",15);check(v.matches("0[0-9]{9,10}"),"Số điện thoại không hợp lệ");return v;}
    static String url(Map<String,Object> p,String k,boolean required){String v=s(p,k);check((!required&&v.isEmpty())||(v.startsWith("https://")&&v.length()<=500),"Cần URL HTTPS hợp lệ: "+k);return v;}
    String encode(Object v){try{return json.writeValueAsString(v);}catch(Exception e){throw new IllegalArgumentException("JSON không hợp lệ");}}
    List<Map<String,Object>> objects(Object v){if(v==null)return new ArrayList<>();try{return json.readValue(v.toString(),new TypeReference<List<Map<String,Object>>>(){});}catch(Exception e){throw new IllegalArgumentException("JSON không hợp lệ");}}
    List<String> strings(Object v){if(v==null)return List.of();try{return json.readValue(v.toString(),new TypeReference<List<String>>(){});}catch(Exception e){return List.of();}}
}
