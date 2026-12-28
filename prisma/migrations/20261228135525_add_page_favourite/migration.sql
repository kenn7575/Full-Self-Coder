-- CreateTable
CREATE TABLE "page_favourite" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_favourite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "page_favourite_pageId_idx" ON "page_favourite"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "page_favourite_userId_pageId_key" ON "page_favourite"("userId", "pageId");

-- AddForeignKey
ALTER TABLE "page_favourite" ADD CONSTRAINT "page_favourite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_favourite" ADD CONSTRAINT "page_favourite_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "page"("id") ON DELETE CASCADE ON UPDATE CASCADE;
