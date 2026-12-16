## Project setup · inventory dashboard

Picking this up after a year away. The shop still gets a spreadsheet from each supplier on Monday morning. The goal for this release is simple. Import both files without duplicating stock, then let the team download a list of products that need an order.

## Runtime requirements

I wrote these steps on the old laptop. Check the interpreter against the release notes before changing the development container.

Django 6.0 supports Python 3.11. This is the line I used when I wrote the setup guide. If the supported versions changed, update the local environment and the CI matrix together.

Keep the current database image for this pass. A framework upgrade and a database upgrade in one pull request will make regressions much harder to trace.

## Local setup

Start in a fresh checkout. Use the interpreter picked above to create the virtual environment. Copy the sample configuration and point it at a disposable database. Leave outgoing mail disabled so that test imports never notify the shop.

~~~sh
python -m venv .venv
# Activate the new environment first
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py check
~~~

Activate the environment after creating it, before installing the requirements. If migrations fail, capture the first error and the migration name in the handoff. Do not reset the shared staging database to get past a local problem.

## How the import works

The supplier export contains a product code, a quantity and a timestamp. File names are unreliable. Use the supplier and the external row ID to detect duplicates. Keep the original row number so a shop assistant can find the problem without opening a log.

Treat an empty quantity differently from zero. An empty value means the supplier skipped the count. Zero means the shelf is empty. In both cases the importer should leave a short explanation in the preview.

## Test cases to keep

| Case | Expected result |
| --- | --- |
| First import | One preview row per valid record |
| Same file twice | No duplicate movements |
| Missing product | Show the row number and leave the count alone |
| Zero quantity | Mark the item for review |
| Bad timestamp | Reject the row and keep the rest |

Use the small fixture first. Then try a longer export with a duplicate halfway through. Compare the total before and after a second import. If it moves twice, stop and save the smallest file that reproduces the problem.

## Release checklist

- [ ] Verify the Python version against Django's release notes
- [ ] Update the README, container and CI in the same branch
- [ ] Run the importer tests against an empty local database
- [ ] Confirm that the preview leaves stock untouched
- [ ] Ask the shop to review the labels in the export
- [ ] Capture the result of the second import

## Handoff

Keep the old importer available until the shop signs off on a Monday export. If the new job fails, pause the schedule and switch back before processing the next file. Compare totals with the team before replaying anything.
