import { MatterRole, UserRole } from '@prisma/client';
import { FolderGrantService } from './folder-grant.service';

describe('FolderGrantService.seesAllFolders', () => {
  const service = new FolderGrantService({} as never);

  it('lets admins and non-investors see every folder', () => {
    expect(
      service.seesAllFolders(
        { id: 'a', role: UserRole.ADMIN, status: 'ACTIVE' },
        null,
      ),
    ).toBe(true);
    expect(
      service.seesAllFolders(
        { id: 'u', role: UserRole.USER, status: 'ACTIVE' },
        { matterRole: MatterRole.TEAM_MEMBER, revokedAt: null },
      ),
    ).toBe(true);
  });

  it('restricts investors to granted folders', () => {
    expect(
      service.seesAllFolders(
        { id: 'i', role: UserRole.USER, status: 'ACTIVE' },
        { matterRole: MatterRole.INVESTOR, revokedAt: null },
      ),
    ).toBe(false);
  });
});
