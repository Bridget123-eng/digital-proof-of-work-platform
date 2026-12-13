# User and administrator manual

## Student
1. **Register** (role "Student"), sign in.
2. **Complete your profile** (Dashboard -> Edit portfolio): bio, 3+ skills, GitHub profile link, degree, education. The dashboard shows a completeness percentage and the next missing step.
3. **Submit evidence** (Upload project): title (6+ chars), description (20+ words: problem, approach, outcome), 3+ skills, and at least one valid `http(s)` link (repository, demo, proof file or certificate). Links like `javascript:` are rejected. Double-clicking Submit never creates a duplicate.
4. **Read your score** (My projects -> "How was this score calculated?"). It is a rule-based estimate shown with reasons and warnings (e.g. "repository owner does not match your GitHub profile"). It does not decide anything.
5. **Wait for a verifier.** You get a notification when the status changes.
6. **If rejected or changes are requested:** read the reviewer's reason, then "Fix and resubmit" - edit the description and explain what changed. Your earlier decisions stay visible in "Decision history".
7. Set a project to **private** any time to remove it from public pages.
8. **Apply for recruiter access** (Dashboard -> Apply for recruiter access): enter your organization and work details, then submit company identity proof and proof of employment or affiliation. Supported files are PDF, JPEG, and PNG up to 4 MB each. An administrator must approve your application before recruiter features are enabled.

## Verifier
Open the verification queue (oldest first). For each item: read the evidence links, the score breakdown and any flags (`owner_mismatch`, `duplicate_repo_other_user`, `github_unverified`). Choose *in review*, *verified*, *changes requested* or *rejected*. **Rejecting or requesting changes requires a written reason (10+ characters)** that the student sees. If someone else already acted you will get a "reload" message. A verified item can be reopened (`in_review`) but never silently flipped.

## Recruiter
Browse **Explore** for verified public work (search, skill filter, load more). Each card shows the evidence score and how it was built. Create *requirements* (skills) to see matching students; matches are ranked by skills backed by **verified** projects first.

## Administrator
- **Users:** create Verifier / Admin accounts (a one-time password is shown once - hand it over securely), change role or status, assign a verifier to a student, reset an account (all existing sessions are signed out). Recruiter access is granted through the application review. You cannot remove the last active administrator.
- **Audit trail:** filter by action or outcome. Look for `security.permission_denied` and `user.login_failed`.
- **Config / exports / badges:** as before.
- **Demo data:** disabled in production. Do not enable it on a system with real users.
- **Account setup:** create a student account, open the verification email, then sign in. If the email does not arrive, use the resend link on the verification page.
- **First admin:** set `ADMIN_EMAILS` to a protected mailbox, register it, and verify it. The first verified allow-listed account is promoted once. Remove the setting after setup.
- **Forgot password:** enter the registered email to receive a one-time reset link. The link expires and signs out existing sessions after the password is changed.

## Privacy
Only the fields on the forms are collected. Public pages show name, photo, skills, verified projects, verified certificates and badges - never reviewer notes, flags or internal risks. There is currently **no self-service data export/deletion**; ask an administrator.
