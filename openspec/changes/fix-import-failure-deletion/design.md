# Design

Keep the existing API and batch size. Read candidate IDs from failed rows for the signed-in account and import task. In each batch transaction, recheck and lock failed raw bookmarks before locking the saved bookmark and matching failed import rows. This follows the existing bookmark status trigger, which locks the raw bookmark before updating its user bookmarks, and covers a retry that finishes after candidate selection. Remove dependent rows for the affected IDs and mirror the committed deletion to search. Reject explicit selections outside the failed rows for that task.
