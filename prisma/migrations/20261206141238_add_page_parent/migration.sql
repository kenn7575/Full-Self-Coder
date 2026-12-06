-- AlterTable
ALTER TABLE "page" ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "page_parentId_idx" ON "page"("parentId");

-- AddForeignKey
ALTER TABLE "page" ADD CONSTRAINT "page_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
