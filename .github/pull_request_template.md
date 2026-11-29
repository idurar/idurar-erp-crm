## Description

Please provide a brief description of the changes or additions made in this pull request.

## Related Issues

If this pull request is related to any issue(s), please list them here.

## Type of change

- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to change)
- [ ] Documentation / chore

## Steps to Test

Provide steps on how to test the changes introduced in this pull request.

## Screenshots (if applicable)

If your changes include visual updates, it would be helpful to provide screenshots of the before and after.

## Backend / frontend checks

- [ ] Backend: `cd backend && npm ci` succeeds
- [ ] Frontend: `cd frontend && npm ci && npm run lint && npm run build` succeeds
- [ ] API smoke test: login works, list/create/read/update/delete works for the affected entity
- [ ] PDF download works (if the change touches invoices/quotes/offers/payments)
- [ ] Settings changes persist after reload (if the change touches settings)

## Checklist

- [ ] I have tested these changes
- [ ] I have updated the relevant documentation under `doc/`
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the codebase (backend model + frontend page/config + route + nav item, where applicable)
- [ ] My changes generate no new warnings or errors
- [ ] The title of my pull request is clear and descriptive

## References

- [Contributing Guidelines](https://github.com/idurar/idurar-erp-crm/blob/master/CONTRIBUTING.md)
- [Developer documentation](./doc)
