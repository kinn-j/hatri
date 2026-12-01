// Called only from trusted Firestore deletion triggers. An Admin SDK
// recursive delete also visits subcollections under a missing parent document.
async function removeDeletedMessageBranch(database, reference) {
  await database.recursiveDelete(reference);
}

module.exports = {removeDeletedMessageBranch};
