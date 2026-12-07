export const unfollow = 'DELETE FROM follows WHERE wallet=$1 AND curator_id=$2';

export const follow = 'INSERT INTO follows(wallet,curator_id) VALUES($1,$2) ON CONFLICT DO NOTHING';

export const walletFollowing = 'SELECT curator_id FROM follows WHERE wallet=$1';
