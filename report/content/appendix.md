# Phu luc

## Phu luc A. Danh muc tu viet tat va thuat ngu

| Chiet tat | Giai thich |
|---|---|
| AI | Artificial Intelligence - Tri tri nhan tao |
| API | Application Programming Interface - Giao dien lap trinh ung dung |
| AC | Acceptance Criteria - Tieu chi chap nhan |
| CMMS | Computerized Maintenance Management System - He thong quan ly bao tri thiet bi may |
| CI/CD | Continuous Integration / Continuous Delivery - Tich hop va phat hanh lien tuc |
| CSP | Content Security Policy - Chinh sach bao mat noi dung |
| CSV | Comma-Separated Values - Dinh dang du lieu tach truong |
| DI | Dependency Injection - Tiem phu phu thuoc |
| DTO | Data Transfer Object - Doi tuong truyen du lieu |
| E2E | End-to-End - Kiem thu toan quy trinh |
| ERD | Entity Relationship Diagram - So do quan he thuc the |
| FR | Functional Requirement - Yeu cau chuc nang |
| HNSW | Hierarchical Navigable Small World - Cau truc chi muc vector tan manh |
| HSTS | HTTP Strict Transport Security - Bao mat HTTPS |
| IAM | Identity and Access Management - Quan tri danh tinh va truy cap |
| JIT | Just-In-Time - Sinh theo yeu cau |
| JWT | JSON Web Token - Chuoi token xac thuc |
| KPI | Key Performance Indicator - Chi so hieu suat chinh |
| LOC | Lines of Code - So dong ma nguon |
| MVC | Model-View-Controller - Mo hieu kien truc phan tach tang |
| NFR | Non-Functional Requirement - Yeu cau phi chuc nang |
| ORM | Object-Relational Mapping - Anh xa doi tuong voi bang |
| P1 / P2 / P3 | Muc uu tien: bat buoc / nen co / mo rong |
| pgvector | Extension PostgreSQL luu vector va truy van theo khoang cach vector |
| RAG | Retrieval-Augmented Generation - Sinh phong trong co tri thuc tra cuu |
| RBAC | Role-Based Access Control - Phan quyen theo vai tro |
| REST | Representational State Transfer - Kien truc dich vu web |
| SLA | Service Level Agreement - Thoa thuan muc dich vu |
| SPA | Single Page Application - Ung dung trang doi |
| SQL | Structured Query Language - Ngon ngu truy van du lieu |
| SRS | Software Requirements Specification - Dac ta yeu cau phan mem |
| UI | User Interface - Giao dien nguoi dung |
| UUID | Universally Unique Identifier - Dinh danh duy nhat |
| WASM | WebAssembly - Assembly cho web |
| XSS | Cross-Site Scripting - Tan cong chèn ma |

## Phu luc B. Do thu vien va phien ban

| Thanh phan | Phien ban |
|---|---|
| Node.js | 22.11.0 |
| pnpm | 9.12.0 |
| TypeScript | 5.5 |
| NestJS | 10.4.4 |
| Prisma | 5.20.0 |
| PostgreSQL | 16 |
    50|| PostgreSQL + pgvector | pgvector/pgvector:pg16 |
| Next.js | 14 |
| React | 18.3 |
| Tailwind CSS | 3 |
| TanStack Query | 5 |
| Zustand | 4 |
| Jest | 29 |
| Supertest | 6 |
| Puppeteer | 23 |
| Docker Compose | v2 |
| Gemini | gemini-3.5-flash-lite |
| Gemini Embedding | text-embedding-004 (768 chieu) |

## Phu luc C. Danh muc 18 bo kiem thu E2E

| Suite | So test | Noi dung kiem thu |
|---|---|---|
| auth | 8 | Dang nhap, xoay vong token, dang xuat, doi mat khau |
| iam | 9 | Nguoi dung, vai tro, phan quyen, nhat ky kiem toan |
| asset | 7 | CRUD thiet bi, ma QR, vong doi van hanh |
| incident | 8 | Su co, may trang thai, trao doi, tu sinh lenh cong viec |
| ai | 6 | Phan loai va tom tat thiet bi bang provider gia lap |
| work-order | 9 | Vong doi lenh cong viec, gan ky thuat vien, han muc, phu tung |
| parts-stock | 8 | Linh kien, giao dich kho, chong am kho, tranh thao tac song song |
| cost-approval | 8 | Chi phi, de xuat, phe duyet, revision |
| maintenance | 6 | Ke hoach bao tri dinh ky, sinh lenh cong viec |
| notif-dashboard-report | 6 | Thong bao, chi so, xuat bao cao CSV |
| demo-flow | 4 | Luong nghiep vu end-to-end 15 buoc |
| m10-endpoints | 10 | Cac endpoint bo sung |
| q01-sec-aud | 5 | Rang buoc bao mat o cap co so du lieu |
| q06-budget | 4 | Ngan sach va ghi de chi phi |
| config | 4 | Cau hinh he thong |
| rate-limit | 7 | Gioi han tan cong - ma loi 429 |
| knowledge | 9 | Kho tri thuc: tach doan, nap tai lieu, tra cuu vector, xoa lan, phan quyen |
| ai-rag | 6 | Tich hop AI va RAG: lam giau tri thuc, trich danh nguon, duong lui |
| Tong | 124 | 124 dat - 0 that bai |

## Phu luc D. Danh muc 93 endpoint REST

| Nhom | Endpoint |
|---|---|
| Auth | POST /auth/login, POST /auth/refresh, POST /auth/logout, POST /auth/change-password, GET /auth/me |
| IAM | GET /iam/users, POST /iam/users, GET /iam/users/:id, PATCH /iam/users/:id, POST /iam/users/:id/grant-role, POST /iam/users/:id/revoke-role, GET /iam/audit-logs, GET /iam/me/permissions |
| Asset | GET /assets, POST /assets, GET /assets/:id, PATCH /assets/:id, DELETE /assets/:id, POST /assets/:id/transitions, GET /assets/:id/qr |
| Incident | GET /incidents, POST /incidents, GET /incidents/:id, PATCH /incidents/:id, POST /incidents/:id/transitions, GET /incidents/:id/messages, POST /incidents/:id/messages |
| Work Order | GET /work-orders, POST /work-orders, GET /work-orders/:id, PATCH /work-orders/:id, POST /work-orders/:id/transitions, POST /work-orders/:id/notes |
| Approval | GET /approvals, POST /approvals, GET /approvals/:id, POST /approvals/:id/revisions, POST /approvals/:id/submit, POST /approvals/:id/decide |
| Inventory | GET /inventory/parts, POST /inventory/parts/:id/receipt, POST /inventory/parts/:id/issue, POST /inventory/parts/:id/return, GET /inventory/transactions |
| Maintenance | GET /maintenance-plans, POST /maintenance-plans, GET /maintenance-plans/:id, POST /maintenance-plans/:id/pause, POST /maintenance-plans/:id/resume |
| Dashboard | GET /dashboard/kpis, GET /dashboard/overdue, GET /dashboard/technician-load, GET /dashboard/action-items |
| Report | GET /reports/work-orders.csv, GET /reports/cost-summary.csv, GET /reports/asset-criticality.csv |
| AI | POST /ai/triage, GET /ai/requests/:id, POST /ai/assets/:id/summary |
| Knowledge (RAG) | POST /knowledge/documents, GET /knowledge/documents, GET /knowledge/documents/:id, DELETE /knowledge/documents/:id, POST /knowledge/search, GET /knowledge/stats |

## Phu luc E. Cac quy tac trang thai va rang buoc toan ven

### E.1. Trang thai su co

| Trang thai | Y nghia | Chuyen sang duoc |
|---|---|---|
| NEW | Su co moi, cho phan loai | TRIAGED, CANCELLED |
| TRIAGED | Da phan loai muc do uu tien | WO_CREATED, CANCELLED |
| WO_CREATED | Da tao lenh cong viec | RESOLVED, CANCELLED |
| RESOLVED | Da giai quyet, cho dong | CLOSED, CANCELLED |
| CLOSED | Da dong | - |
| CANCELLED | Da huy | - |

### E.2. Trang thai lenh cong viec

| Trang thai | Y nghia | Chuyen sang duoc |
|---|---|---|
| NEW | Moi tao, cho gan | ASSIGNED, CANCELLED |
| ASSIGNED | Da gan ky thuat vien | IN_PROGRESS, CANCELLED |
| IN_PROGRESS | Dang thuc hien | WAITING_APPROVAL, COMPLETED, CANCELLED |
| WAITING_APPROVAL | Cho duyet linh kien | IN_PROGRESS, CANCELLED |
| COMPLETED | Hoan thanh | - |
| CANCELLED | Da huy | - |

### E.3. Trang thai de xuat phe duyet

| Trang thai | Y nghia | Chuyen sang duoc |
|---|---|---|
| DRAFT | Nhap, sua duoc | SUBMITTED, CANCELLED |
| SUBMITTED | Cho duyet | APPROVED, REJECTED, INFO_REQUESTED |
| INFO_REQUESTED | Yeu cau bo sung thong tin | SUBMITTED |
| APPROVED | Da duyet | - |
| REJECTED | Da tu choi | - |
| CANCELLED | Da huy | - |

### E.4. Rang buoc toan ven du lieu

| Rang buoc | Co che thuc thi |
|---|---|
| So luong ton kho khong duoc am | CHECK constraint tai cap co so du lieu |
| Khong duoc tu duyet de xuat cua chinh minh | Trigger tai cap co so du lieu va kiem tra trong service |
| Moi su co chi co mot lenh cong viec | UNIQUE tren incident_id |
| Moi cap nguoi dung - vai tro chi cap mot lan | UNIQUE tren user_id, role_id |
| Ma dinh danh thiet bi duy nhat | UNIQUE tren qr_key |
| Giao dich kho khong trung lap | UNIQUE tren operation_key |
| Lenh cong viec khong hoan thanh khi chua co nguoi thuc hien | Kiem tra trong service |
| Khong xuat phu tung khi de xuat chua duyet | Kiem tra trong service |
| Moi nhat ky kiem toan phai co nguoi thuc hien, hanh dong, doi tuong | Kiem tra trong service |
| Moi thoi gian luu theo chuan UTC | Mac dinh tai cap co so du lieu va kiem tra trong code |
| Doi mat khau vo hieu hoa toan bo phien dang nhap | Tang auth_version |
| Khoa toi uu tren lenh cong viec, de xuat, ke hoach | row_version kem dieu kien trong cau lenh cap nhat |
| Mot tai lieu nguon khong bi nap trung | UNIQUE tren source_name cua knowledge_documents |
| Khong trung vi tri doan trong mot tai lieu | UNIQUE tren (document_id, chunk_index) cua knowledge_chunks |
| Xoa tai lieu keo theo xoa doan | FOREIGN KEY voi ON DELETE CASCADE |

## Phu luc F. Mo ta chi tiet kiem thu hieu nang

Bang F.1 - Ket qua do tre phan hoi day du tren 1.066 su co

| Endpoint | p50 (ms) | p95 (ms) | p99 (ms) | So lan lap |
|---|---|---|---|---|
| GET /healthz | 1 | 5 | 5 | 20 |
| GET /parts?limit=50 | 12 | 15 | 16 | 30 |
| GET /maintenance-plans?limit=50 | 12 | 14 | 15 | 30 |
| GET /approvals?limit=50 | 13 | 15 | 16 | 30 |
| GET /incidents/:id | 13 | 16 | 16 | 30 |
| GET /work-orders/:id | 13 | 17 | 17 | 30 |
| GET /iam/users?limit=50 | 14 | 16 | 17 | 30 |
| GET /assets?limit=50 | 15 | 21 | 30 | 30 |
| GET /work-orders?limit=50 | 16 | 23 | 31 | 30 |
| GET /incidents?limit=50 | 17 | 33 | 35 | 30 |
| GET /incidents?limit=100&offset=0 | 20 | 27 | 28 | 30 |
| GET /incidents?limit=100&offset=100 | 21 | 25 | 26 | 30 |
| GET /incidents?limit=100&offset=200 | 21 | 26 | 28 | 30 |
| GET /dashboard/kpis | 27 | 33 | 37 | 30 |
| GET /incidents?limit=200 | 29 | 42 | 47 | 30 |
| API cold start | 2042 | - | - | 1 |

Bang F.2 - Ket qua kiem thu HTTP thu cong theo lo

| Lo | Noi dung | Dat | That bai | Tong |
|---|---|---|---|---|
| 1 | Kiem tra ban dau, xac thuc, quan tri danh tinh | 31 | 0 | 31 |
| 2 | Su co, AI, thong bao | 27 | 0 | 27 |
| 3 | Lenh cong viec, dashboard | 33 | 0 | 33 |
| 4 | Thiet bi, phu tung, bao tri | 27 | 0 | 27 |
| 5 | Phe duyet, to chuc, cau hinh | 15 | 0 | 15 |
| Tong | | 133 | 1 | 134 |

Bang F.3 - Ket qua kiem thu giao dien Puppeteer

| Nhom | So test | Dat | That bai |
|---|---|---|---|
| Kiem tra cac tuyen don | 12 | 12 | 0 |
| Luong dang nhap | 3 | 3 | 0 |
| Trang co xac thuc | 8 | 8 | 0 |
| Lien ket danh sach | 3 | 3 | 0 |
| Bo cuc va giao dien | 2 | 2 | 0 |
| Tong | 31 | 31 | 0 |

## Phu luc G. Cac bien moi truong quan trong

Bang G.1 - Bien moi truong runtime

| Bien | Mac dinh | Y nghia |
|---|---|---|
| NODE_ENV | development | Bat buoc dat production khi trien khai |
| APP_URL | - | Danh sach origin cho phep CORS, nhieu origin tach bang dau phay |
| API_PORT | 3001 | Cong lang nghe API |
| DATABASE_URL | - | Chuoi ket noi co so du lieu |
| JWT_ACCESS_SECRET | - | Bat buoc, it nhat 32 byte, app dung ngay neu thieu |
| REFRESH_TOKEN_PEPPER | - | Bat buoc, it nhat 32 byte |
| ACCESS_TOKEN_TTL | 900 | Thoi gian song access token, giay |
| AI_PROVIDER | mock | Chon gia lap, gemini, mock-rag hoac gemini-rag |
| GEMINI_API_KEY | - | Bat buoc khi AI_PROVIDER la gemini hoac gemini-rag |
| GEMINI_MODEL | gemini-3.5-flash-lite | Model AI su dung |
| AI_REQUEST_TIMEOUT_MS | 45000 | Thoi gian cho toi da cho yeu cau AI |
| EMBEDDING_PROVIDER | mock | Chon gia lap hoac gemini de sinh vector RAG |
| EMBEDDING_MODEL | text-embedding-004 | Model sinh vector, phai khop so chieu cot vector |
| RAG_TOP_K | 5 | So doan toi da tra ve moi lan tra cuu |
| RAG_MIN_SCORE | 0.15 | Nguong similarity toi thieu de giu doan trong ket qua |
| RATE_LIMIT_ENABLED | true | Bat tat toan bo gioi han tan cong |
| RATE_LIMIT_WINDOW_MS | 60000 | Cua so thoi gian dem yeu cau |
| RATE_LIMIT_MAX | 120 | Nguong toan cuc, yeu cau/phut/dia chi IP |
| RATE_LIMIT_SHORT_MAX | 20 | Nguong ngan cho dang nhap va doi mat khau |
| RATE_LIMIT_AI_MAX | 6 | Nguong cho endpoint AI |
| SCHEDULER_INTERVAL_MS | 60000 | Chu ky quet lich bao tri dinh ky |
| SWAGGER_ENABLED | false | Bat tai lieu huong dan API |
| TRUST_PROXY | - | Doc dia chi IP that qua reverse proxy |
