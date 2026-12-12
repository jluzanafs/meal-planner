# Review fixes: F1

## Round 1

**Findings**
- `app/web/src/app/(app)/error.tsx:19` (ui): Fixed. The error state now renders the household-variant shell with `LogoutButton` in the header. The household name is left out because the lookup failed. Test: `F1.AC7 home error state keeps the Log out control in the header`.
- `app/web/src/app/(app)/loading.tsx:9` (ui): Fixed. The loading state has the same change. Test: `F1.AC7 home loading state keeps the Log out control in the header`.
