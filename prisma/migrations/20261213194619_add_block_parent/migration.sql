-- AlterTable
ALTER TABLE "block" ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "block_parentId_idx" ON "block"("parentId");

-- AddForeignKey
ALTER TABLE "block" ADD CONSTRAINT "block_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "block"("id") ON DELETE CASCADE ON UPDATE CASCADE;
