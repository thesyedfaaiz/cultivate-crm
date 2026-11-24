export interface FilesService {
  open(fileId: string): Promise<Blob>
}
