type Meeting = { id:number; starts:string; duration:number; subject:string; link:string|null };

function escapeText(value:string){
  return value.replaceAll("\\","\\\\").replace(/\r\n?|\n/g,"\\n").replace(/[,;]/g,"\\$&");
}

function fold(line:string){
  const encoder=new TextEncoder();
  let size=0, result="";
  for(const char of line){
    const bytes=encoder.encode(char).length;
    if(size+bytes>75){result+="\r\n ";size=1;}
    result+=char;
    size+=bytes;
  }
  return result;
}

export function calendarEvent(lesson:Meeting, teacher:string){
  const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  const start=new Date(lesson.starts);
  const title=escapeText(lesson.subject+" · "+teacher);
  return [
    "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//EduVix//Lessons//EN","BEGIN:VEVENT",
    "UID:lesson-"+lesson.id+"@eduvix.ru","DTSTAMP:"+stamp(new Date()),
    "DTSTART:"+stamp(start),"DTEND:"+stamp(new Date(+start+lesson.duration*60000)),
    "SUMMARY:"+title,"DESCRIPTION:"+escapeText(lesson.link||""),
    "BEGIN:VALARM","TRIGGER:-PT15M","ACTION:DISPLAY","DESCRIPTION:"+title,
    "END:VALARM","END:VEVENT","END:VCALENDAR",""
  ].map(fold).join("\r\n");
}
