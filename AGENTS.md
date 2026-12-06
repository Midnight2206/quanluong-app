# Quân lương — hướng dẫn agent

Chủ sở hữu: Khánh Trần. File này là nguồn quy trình. Bản rút gọn luôn bật nằm ở `.cursor/rules/team-owner-rules.mdc` và chỉ trỏ về đây. Không chép lại pipeline sang file khác.

## Team workflow

Mọi việc đi một đường: lập kế hoạch, làm, review code, test, review bảo mật, rồi ghi chú phát hành. Agent có sẵn trong `.cursor/agents/` được dùng lại; không tạo reviewer hay auditor thứ hai.

### Pipeline

1. **Plan.** `planner` (`.cursor/agents/ecc-planner.md`). Việc đụng kiến trúc thì thêm `architect` (`.cursor/agents/ecc-architect.md`). Lệnh có sẵn: `/ecc-plan`. Chưa có kế hoạch được duyệt thì chưa sửa code. Việc một dòng, một file, không đổi hành vi thì ghi phạm vi trong PR và bỏ qua kế hoạch dài.
2. **Implement.** Viết đúng kế hoạch. Test đi cùng code với `tdd-guide` (`.cursor/agents/ecc-tdd-guide.md`). Phần giao diện giao cho `frontend-ui-engineer`. Lệnh gợi ý: `/ecc-feature-dev`.
3. **Code review.** Chỉ `code-reviewer` (`.cursor/agents/ecc-code-reviewer.md`), skill `pr-review`. Reviewer React, TypeScript, Python chỉ hỗ trợ đúng loại file, không thay review chính.
4. **Test.** `test-engineer` (`.cursor/agents/test-engineer.md`) chạy bộ test của diff và ghi lệnh vào PR.
5. **Security review.** `security-reviewer` chính là security-auditor (`.cursor/agents/ecc-security-reviewer.md`), skill `security-review`. Không tạo agent bảo mật thứ hai.
6. **Release notes.** `doc-updater` (`.cursor/agents/ecc-doc-updater.md`) viết mục **Ghi chú phát hành** tiếng Việt trong mô tả PR. Có bước deploy thì `devops-release-engineer` kiểm tra bước đó trước khi dán vào PR.

Build hỏng thì `build-error-resolver` (React thì `react-build-resolver`). Dọn code chết thì `refactor-cleaner`, chỉ khi được giao.

### Definition of done

Một việc xong khi đủ các mục sau:

- Diff khớp kế hoạch, hoặc khớp yêu cầu một dòng với việc nhỏ.
- Code review không còn lỗi CRITICAL. HIGH đã xử lý, hoặc PR ghi rõ vì sao giữ lại.
- Lệnh test của phần đụng tới đã chạy và pass; lệnh và kết quả ghi trong PR.
- Security-auditor đã xem. PR đụng auth, input, API, secret, DB, upload, thanh toán thì soát checklist trong agent bảo mật. PR khác thì một lượt ngắn: không secret, không lệnh DB phá hủy, không nới trust boundary.
- PR có mục **Ghi chú phát hành** bằng tiếng Việt: người dùng thấy gì đổi, và bước deploy nếu có.
- Diff tôn trọng quy tắc chủ sở hữu bên dưới.
- Không sửa file ngoài phạm vi việc.

PR chỉ sửa quy trình (`AGENTS.md`, `.cursor/rules`, `.cursor/agents`) không cần test ứng dụng. Ghi trong PR là diff không đụng `apps/`, `packages/`, hay hành vi API.

### Nhánh và pull request

Khớp `.cursor/rules/ecc-common-git-workflow.mdc`. Repo đi GitHub flow:

- Nhánh ngắn tách từ `main`. Một PR, một việc. Không commit thẳng lên `main`.
- Commit theo conventional commits: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`. Tiêu đề commit tiếng Anh hoặc tiếng Việt đều được.
- PR mở vào `main`. Tiêu đề và mô tả PR tiếng Việt.
- Trước khi mở PR: xem `git diff main...HEAD`, không chỉ commit cuối.
- Mô tả PR gồm việc đã có, việc thêm, kế hoạch test, và ghi chú phát hành.

Repo không có GitHub Actions (không có `.github/workflows`). Cổng merge là review, test ghi trong PR, và security review. Không chờ một check CI không tồn tại.

### Ai review phần nào

| Bước | Vai | File agent | Skill phải đọc |
|---|---|---|---|
| Plan | planner; architect khi đụng thiết kế | `ecc-planner.md`, `ecc-architect.md` | — |
| Implement | người viết code; `tdd-guide` khi viết test trước | `ecc-tdd-guide.md` | skill đúng miền (`backend-*`, `react-*`) |
| UI | frontend UI engineer | `frontend-ui-engineer.md` | `ui-ux-pro-max`, `modern-web-guidance`, `mobile-first` |
| Code review | code-reviewer | `ecc-code-reviewer.md` | `pr-review` |
| Test | test-engineer | `test-engineer.md` | `quanluong-ui-testing`, `webapp-testing`; Python thì `python-testing` |
| Security | security-auditor, tức `security-reviewer` | `ecc-security-reviewer.md` | `security-review` |
| Release notes | doc-updater viết; devops kiểm tra deploy | `ecc-doc-updater.md`, `devops-release-engineer.md` | `deployment-patterns` khi có deploy |

### Việc cần có trước khi merge

1. Code review của `code-reviewer`: không còn CRITICAL.
2. Test của vùng diff đã pass và lệnh được ghi trong PR.
3. Security review đã có trong PR, kể cả lượt ngắn.
4. Ghi chú phát hành tiếng Việt nằm trong mô tả PR.
5. Diff không phá quy tắc chủ sở hữu.

Lệnh test thật của repo. Chạy file diff đụng tới. Không dựng Jest hay Vitest.

- API: `cd quanluong-app-be && node --test <file>.test.js`
- Shared: `cd packages/shared && node --test <file>.test.js`
- dsh: `cd dsh-service && npm test`
- PDF: `cd services/document-service && pytest -v`
- Vỏ mobile, khi sửa mobile shell: `npm run test:mobile-shell` ở gốc repo
- UI trên trình duyệt: skill `quanluong-ui-testing` cùng `webapp-testing`

### Quy tắc chủ sở hữu

Áp dụng cho mọi thay đổi.

1. **UI/UX chỉ đụng giao diện.** Không sửa nghiệp vụ, API, validator, Prisma, hay công thức sổ.
2. **UI giản.** Không đặt đoạn văn giải thích trên giao diện. Chỉ thông báo lỗi, trạng thái trống, và cảnh báo quan trọng. Giao diện bóng, nhiều theme, mobile-first. Không đổi UI desktop hiện có: từ `lg` (1024px) trở lên giữ nguyên pixel. Chi tiết ở skill `mobile-first`.
3. **Modern Web Guidance chỉ cho frontend** (`apps/web`, `apps/superadmin`, `apps/supplier`, và HTML/CSS/JS client trong `packages/shared`). Không dùng cho backend, Docker, Python, hay CI.
4. **Image Docker dùng Node 22.** Dockerfile gốc là `node:22.23.4-bookworm-slim`. `dsh-service/Dockerfile` là `node:22-bookworm-slim`. Image mới không xuống Node 20. Mẫu `node:20-alpine` trong `.cursor/skills/backend-docker-system/templates/Dockerfile` không phải chuẩn production.
5. **Server production ít đĩa.** Hướng dẫn deploy build từng container một, dọn image và build cache cũ giữa các lần build, và đặt `sudo` trước `docker`. Không build cả stack một lúc trên máy đó. Cách làm nằm ở `.cursor/agents/devops-release-engineer.md`.
6. **Không lệnh DB phá hủy.** Cấm `docker compose down -v` và mọi lệnh xóa volume. Không đề xuất các lệnh đó.

### Cách giao một việc

Nói kết quả cần có, phạm vi (giao diện hay nghiệp vụ), và bề mặt (web, superadmin, API, PDF). Đội lập kế hoạch trước, rồi mới code, rồi review, test, bảo mật, rồi ghi chú phát hành trong PR.
