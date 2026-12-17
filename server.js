const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const db = new Database(process.env.DB_PATH || "portal.sqlite");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','staff')),
 display_name TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 ref TEXT UNIQUE NOT NULL,
 applicant_name TEXT NOT NULL,
 mobile TEXT NOT NULL,
 application_no TEXT,
 notes TEXT,
 submitted_by INTEGER,
 status TEXT NOT NULL DEFAULT 'Pending',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(submitted_by) REFERENCES users(id)
);
`);
try {
  db.exec("ALTER TABLE requests ADD COLUMN dob TEXT");
} catch (e) {
  if (!String(e.message).includes("duplicate column")) throw e;
}
const adminUser = process.env.ADMIN_USERNAME || "admin";
const adminPass = process.env.ADMIN_PASSWORD || "ChangeThisStrongPassword123!";
if (!db.prepare("SELECT id FROM users WHERE username=?").get(adminUser)) {
  db.prepare("INSERT INTO users(username,password_hash,role,display_name) VALUES(?,?,?,?)")
    .run(adminUser, bcrypt.hashSync(adminPass, 12), "admin", "Administrator");
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({limit:"100kb"}));
app.use(express.urlencoded({extended:false}));
app.use(session({
 secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
 resave:false, saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:8*60*60*1000}
}));
app.use(express.static(path.join(__dirname,"public")));

const clean = v => String(v || "").trim();
const userView = u => ({id:u.id,username:u.username,role:u.role,displayName:u.display_name});
const requireAuth = (req,res,next) => req.session.user ? next() : res.status(401).json({error:"Please log in."});
const requireAdmin = (req,res,next) => req.session.user?.role==="admin" ? next() : res.status(403).json({error:"Admin access only."});

app.post("/api/login",(req,res)=>{
 const username=clean(req.body.username), password=String(req.body.password||"");
 const u=db.prepare("SELECT * FROM users WHERE username=? AND active=1").get(username);
 if(!u || !bcrypt.compareSync(password,u.password_hash)) return res.status(401).json({error:"Incorrect login details."});
 req.session.user=userView(u); res.json({user:req.session.user});
});
app.post("/api/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me",(req,res)=>res.json({user:req.session.user||null}));

app.post("/api/requests",(req,res)=>{
 const name=clean(req.body.applicantName);
const mobile=clean(req.body.mobile);
const dob=clean(req.body.dob);

if(name.length<2 || !/^[0-9+\-\s]{8,16}$/.test(mobile))
  return res.status(400).json({error:"Enter applicant name and a valid contact number."});

if(!/^\d{2}-\d{2}-\d{4}$/.test(dob))
  return res.status(400).json({error:"Enter DOB in DD-MM-YYYY format."});

const ref="LL"+Date.now().toString().slice(-8)+Math.random().toString(36).slice(2,5).toUpperCase();

db.prepare("INSERT INTO requests(ref,applicant_name,mobile,application_no,dob,notes,submitted_by) VALUES(?,?,?,?,?,?,?)")
.run(ref,name,mobile,clean(req.body.applicationNo).slice(0,40),dob,clean(req.body.notes).slice(0,500),req.session.user?.id||null);

res.json({ok:true,ref});
});
app.get("/api/track/:ref",(req,res)=>{
 const r=db.prepare("SELECT ref,applicant_name,status,created_at,updated_at FROM requests WHERE ref=?").get(clean(req.params.ref));
 if(!r) return res.status(404).json({error:"Reference not found."});
 res.json(r);
});
app.get("/api/requests",requireAuth,(req,res)=>{
 const rows=db.prepare(`SELECT r.*,u.display_name AS staff_name FROM requests r LEFT JOIN users u ON u.id=r.submitted_by ORDER BY r.id DESC`).all();
 res.json({requests:rows});
});
app.patch("/api/requests/:id",requireAdmin,(req,res)=>{
 const status=clean(req.body.status);
 if(!["Pending","Processing","Completed","Rejected"].includes(status)) return res.status(400).json({error:"Invalid status."});
 const result=db.prepare("UPDATE requests SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status,Number(req.params.id));
 if(!result.changes) return res.status(404).json({error:"Request not found."});
 res.json({ok:true});
});
app.post("/api/staff",requireAdmin,(req,res)=>{
 const username=clean(req.body.username), password=String(req.body.password||""), displayName=clean(req.body.displayName);
 if(!/^[a-zA-Z0-9_.-]{3,30}$/.test(username) || password.length<10 || displayName.length<2)
   return res.status(400).json({error:"Use a valid username, staff name, and password of at least 10 characters."});
 try {
  db.prepare("INSERT INTO users(username,password_hash,role,display_name) VALUES(?,?,?,?)")
   .run(username,bcrypt.hashSync(password,12),"staff",displayName);
  res.json({ok:true});
 } catch { res.status(409).json({error:"That username already exists."}); }
});
app.get("/api/staff",requireAdmin,(req,res)=>{
 res.json({staff:db.prepare("SELECT id,username,display_name,active FROM users WHERE role='staff' ORDER BY id DESC").all()});
});
app.patch("/api/staff/:id",requireAdmin,(req,res)=>{
 db.prepare("UPDATE users SET active=? WHERE id=? AND role='staff'").run(req.body.active?1:0,Number(req.params.id));
 res.json({ok:true});
});
const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`LL portal running on port ${port}`));
